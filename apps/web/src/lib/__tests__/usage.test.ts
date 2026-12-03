/**
 * Usage events: which page is open and for how long, how long a flow
 * takes, what became of a write. And that the last page's time leaves
 * with the send on hide.
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { FLOW_STEPS, initLogger, UsageTracker, type LogEvent } from '@compass/telemetry';
import { procedureOf, setUsageForTest, withWriteResults, writeOutcome } from '../usage';

type Logged = { kind: string; action?: string; target?: string; data?: Record<string, unknown> };

function tracked() {
  const events: Logged[] = [];
  let clock = 1_000;
  const tracker = new UsageTracker(
    (kind, event) => events.push({ kind, ...event }),
    () => clock,
  );
  return {
    tracker,
    events,
    pass: (ms: number) => {
      clock += ms;
    },
    of: (kind: string) => events.filter((e) => e.kind === kind),
  };
}

describe('pages', () => {
  it('opens a page, and leaves it with its time and taps when another opens', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.pass(4_000);
    t.tracker.tap();
    t.tracker.tap();
    t.tracker.openPage('confirm');
    expect(t.events).toEqual([
      { kind: 'page.open', target: 'order', data: { from: null } },
      { kind: 'page.leave', target: 'order', action: 'switch', data: { ms: 4_000, taps: 2 } },
      { kind: 'page.open', target: 'confirm', data: { from: 'order' } },
    ]);
  });

  it('naming the open page again changes nothing', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.tracker.openPage('order');
    expect(t.events).toHaveLength(1);
  });

  it('the background ends the page; coming back opens it again from zero', () => {
    const t = tracked();
    t.tracker.openPage('run');
    t.pass(10_000);
    t.tracker.hide();
    t.tracker.hide();
    t.pass(60_000);
    t.tracker.show();
    t.pass(2_000);
    t.tracker.openPage('history');
    expect(t.of('page.leave')).toEqual([
      { kind: 'page.leave', target: 'run', action: 'hidden', data: { ms: 10_000, taps: 0 } },
      // The minute in the background is nobody's time on the page.
      { kind: 'page.leave', target: 'run', action: 'switch', data: { ms: 2_000, taps: 0 } },
    ]);
    expect(t.of('page.open')[1]).toEqual({
      kind: 'page.open',
      target: 'run',
      data: { from: 'run', resumed: true },
    });
  });
});

describe('writes', () => {
  it('counts the ones that went through, one line per procedure when the page is left', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.tracker.write('order.adjustItem', 'ok', 100);
    t.tracker.write('order.adjustItem', 'ok', 301);
    t.tracker.write('order.setNote', 'ok', 50);
    expect(t.of('write.result')).toEqual([]);
    t.tracker.openPage('confirm');
    expect(t.of('write.result')).toEqual([
      {
        kind: 'write.result',
        target: 'order.adjustItem',
        action: 'ok',
        data: { n: 2, msAvg: 201, msMax: 301 },
      },
      {
        kind: 'write.result',
        target: 'order.setNote',
        action: 'ok',
        data: { n: 1, msAvg: 50, msMax: 50 },
      },
    ]);
    // Counted once.
    t.tracker.flushWrites();
    expect(t.of('write.result')).toHaveLength(2);
  });

  it('a refused, failed or queued write is a line of its own, at once', () => {
    const t = tracked();
    t.tracker.write('order.approve', 'refused', 80.4, 409);
    t.tracker.write('run.purchaseItem', 'failed', 30_000);
    t.tracker.write('run.purchaseItem', 'queued', 0);
    expect(t.events).toEqual([
      {
        kind: 'write.result',
        target: 'order.approve',
        action: 'refused',
        data: { ms: 80, status: 409 },
      },
      { kind: 'write.result', target: 'run.purchaseItem', action: 'failed', data: { ms: 30_000 } },
      { kind: 'write.result', target: 'run.purchaseItem', action: 'queued', data: { ms: 0 } },
    ]);
  });

  it('the hide sends the counted writes too', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.tracker.write('order.adjustItem', 'ok', 10);
    t.tracker.hide();
    expect(t.of('write.result')).toHaveLength(1);
  });
});

describe('flow steps', () => {
  it('a step is timed from the first tap on the page, with the taps and writes it took', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.pass(5_000); // reading, before the first tap
    t.tracker.tap();
    t.pass(20_000);
    t.tracker.write('order.adjustItem', 'ok', 100);
    t.tracker.tap();
    t.pass(10_000);
    t.tracker.tap();
    t.tracker.write('order.submit', 'ok', 200);
    expect(t.of('flow.step')).toEqual([
      {
        kind: 'flow.step',
        target: 'order',
        action: 'submitted',
        data: { ms: 30_000, taps: 3, writes: 2, page: 'order' },
      },
    ]);
  });

  it('the next step on the same page starts from the first tap after the one before', () => {
    const t = tracked();
    t.tracker.openPage('approval');
    t.tracker.tap();
    t.pass(3_000);
    t.tracker.write('order.approve', 'ok', 100);
    t.pass(8_000);
    t.tracker.tap();
    t.pass(1_000);
    t.tracker.write('order.approve', 'ok', 100);
    expect(t.of('flow.step').map((e) => e.data)).toEqual([
      { ms: 3_000, taps: 1, writes: 1, page: 'approval' },
      { ms: 1_000, taps: 1, writes: 1, page: 'approval' },
    ]);
  });

  it('a step nobody tapped for (a replayed write) has no duration', () => {
    const t = tracked();
    t.tracker.openPage('run');
    t.tracker.write('run.finish', 'ok', 100);
    expect(t.of('flow.step')[0]?.data).toEqual({ ms: null, taps: 0, writes: 1, page: 'run' });
  });

  it('a refused write completes no step', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.tracker.tap();
    t.tracker.write('order.submit', 'refused', 100, 409);
    expect(t.of('flow.step')).toEqual([]);
  });

  it('every step names a procedure as the router does: namespace.name', () => {
    for (const [procedure, [flow, step]] of Object.entries(FLOW_STEPS)) {
      expect(procedure).toMatch(/^[a-z]+\.[A-Za-z]+$/);
      expect(flow.length).toBeGreaterThan(0);
      expect(step.length).toBeGreaterThan(0);
    }
  });
});

describe('what leaves the device', () => {
  it('names, counts and durations only', () => {
    const t = tracked();
    t.tracker.openPage('order');
    t.tracker.tap();
    t.tracker.write('order.submit', 'ok', 10);
    t.tracker.write('order.submit', 'refused', 10, 409);
    t.tracker.hide();
    const allowed = new Set([
      'from',
      'resumed',
      'ms',
      'taps',
      'writes',
      'page',
      'n',
      'msAvg',
      'msMax',
      'status',
    ]);
    for (const event of t.events) {
      for (const [key, value] of Object.entries(event.data ?? {})) {
        expect(allowed.has(key)).toBe(true);
        expect(['number', 'string', 'boolean', 'object']).toContain(typeof value);
        if (typeof value === 'object') expect(value).toBeNull();
      }
    }
  });
});

describe('the answers to the app’s writes', () => {
  afterEach(() => setUsageForTest(null));

  it('reads the procedure from the request', () => {
    expect(procedureOf('https://x.example/trpc/order.submit')).toBe('order.submit');
    expect(procedureOf('/trpc/run.purchaseItem?batch=1')).toBe('run.purchaseItem');
    expect(procedureOf('/auth/refresh')).toBeNull();
  });

  it('2xx went through, 4xx was refused, anything else failed', () => {
    expect(writeOutcome(200)).toBe('ok');
    expect(writeOutcome(409)).toBe('refused');
    expect(writeOutcome(403)).toBe('refused');
    expect(writeOutcome(502)).toBe('failed');
  });

  it('reports a POST and hands the answer on untouched; a read is not a write', async () => {
    const t = tracked();
    setUsageForTest(t.tracker);
    const answer = new Response('{"ok":true}', { status: 200 });
    const fetch = withWriteResults(async () => answer);
    expect(await fetch('/trpc/order.adjustItem', { method: 'POST' })).toBe(answer);
    await fetch('/trpc/order.todayBatches?input=%7B%7D', { method: 'GET' });
    t.tracker.flushWrites();
    expect(t.of('write.result')).toEqual([
      {
        kind: 'write.result',
        target: 'order.adjustItem',
        action: 'ok',
        data: { n: 1, msAvg: expect.any(Number), msMax: expect.any(Number) },
      },
    ]);
  });

  it('a refusal and a request that got no answer are reported, and still reach the caller', async () => {
    const t = tracked();
    setUsageForTest(t.tracker);
    const refused = withWriteResults(async () => new Response('{}', { status: 409 }));
    expect((await refused('/trpc/order.approve', { method: 'POST' })).status).toBe(409);
    const down = withWriteResults(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(down('/trpc/run.finish', { method: 'POST' })).rejects.toThrow('Failed to fetch');
    const aborted = withWriteResults(async () => {
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(aborted('/trpc/run.finish', { method: 'POST' })).rejects.toThrow();
    expect(t.of('write.result').map((e) => [e.target, e.action, e.data?.status])).toEqual([
      ['order.approve', 'refused', 409],
      ['run.finish', 'failed', undefined],
    ]);
  });

  it('without a tracker the request goes through as it is', async () => {
    const fetch = withWriteResults(async () => new Response('{}', { status: 200 }));
    expect((await fetch('/trpc/order.submit', { method: 'POST' })).status).toBe(200);
  });
});

describe('the last page leaves with the send on hide', () => {
  it('what a hide listener logs is in the batch sent then', () => {
    const sent: Array<{ kinds: string[]; keepalive: boolean }> = [];
    const logger = initLogger({
      appVersion: 'test',
      maxBatchEvents: 200,
      maxBatchBytes: 60_000,
      storage: null,
      flushIntervalMs: 3_600_000,
    });
    logger.setTransport(async (events: LogEvent[], options) => {
      sent.push({ kinds: events.map((e) => e.kind), keepalive: options?.keepalive === true });
    });
    const tracker = new UsageTracker((kind, event) => logger.log('info', kind, event));
    logger.onHide(() => tracker.hide());
    tracker.openPage('confirm');
    tracker.write('run.markStoreItemsOk', 'ok', 120);

    logger.hide();

    expect(sent).toEqual([
      {
        kinds: ['page.open', 'flow.step', 'page.leave', 'write.result'],
        keepalive: true,
      },
    ]);
    logger.destroy();
  });

  it('a listener that throws does not stop the send', () => {
    const sent: string[][] = [];
    const logger = initLogger({
      appVersion: 'test',
      maxBatchEvents: 200,
      maxBatchBytes: 60_000,
      storage: null,
      flushIntervalMs: 3_600_000,
    });
    logger.setTransport(async (events: LogEvent[]) => {
      sent.push(events.map((e) => e.kind));
    });
    logger.onHide(() => {
      throw new Error('boom');
    });
    logger.log('info', 'app.boot', {});
    logger.hide();
    expect(sent).toEqual([['app.boot']]);
    logger.destroy();
  });
});
