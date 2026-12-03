/**
 * Usage events: which page is open and for how long, how long a flow
 * takes, what became of a write. And that the last page's time leaves
 * with the send on hide.
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { FLOW_STEPS, initLogger, UsageTracker, type LogEvent } from '@compass/telemetry';
import { procedureOf, setUsageForTest, usage, withWriteResults, writeOutcome } from '../usage';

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

describe('counting never changes what the person did', () => {
  afterEach(() => setUsageForTest(null));

  /** A tracker whose logger throws on every event (a full storage, a bug). */
  const broken = () =>
    new UsageTracker(() => {
      throw new Error('the logger broke');
    });

  it('a write that went through is handed on as it came, not reported as failed', async () => {
    setUsageForTest(broken());
    // order.submit completes a flow step, which is logged at once.
    const answer = new Response('{"ok":true}', { status: 200 });
    let calls = 0;
    const fetch = withWriteResults(async () => {
      calls++;
      return answer;
    });
    expect(await fetch('/trpc/order.submit', { method: 'POST' })).toBe(answer);
    expect(calls).toBe(1);
  });

  it('a refusal and a request with no answer reach the caller as themselves', async () => {
    setUsageForTest(broken());
    const refused = withWriteResults(async () => new Response('{}', { status: 409 }));
    expect((await refused('/trpc/order.approve', { method: 'POST' })).status).toBe(409);
    const down = withWriteResults(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(down('/trpc/run.finish', { method: 'POST' })).rejects.toThrow('Failed to fetch');
  });

  it('what the shell and the outbox call does not throw either', () => {
    setUsageForTest(broken());
    const app = usage();
    expect(() => {
      app.openPage('order');
      app.openPage('run');
      app.tap();
      app.write('order.adjustItem', 'queued', 0);
      app.write('order.submit', 'ok', 12, 200);
      app.hide();
      app.show();
    }).not.toThrow();
  });

  it('before the tracker starts every call is a no-op', () => {
    expect(() => {
      usage().openPage('order');
      usage().write('order.adjustItem', 'queued', 0);
    }).not.toThrow();
  });

  it('the outbox counts a queued write through the guarded call', async () => {
    const engine = await Bun.file(new URL('../outbox/engine.ts', import.meta.url)).text();
    expect(engine).toContain("usage().write(procedure, 'queued', 0);");
    expect(engine).not.toMatch(/usage\(\)\?\./);
  });
});

describe('usage events share a send', () => {
  const sending = (over: { quietSendMs?: number; quietSendEvents?: number } = {}) => {
    const sent: string[][] = [];
    const logger = initLogger({
      appVersion: 'test',
      maxBatchEvents: 200,
      maxBatchBytes: 60_000,
      storage: null,
      flushIntervalMs: 3_600_000,
      ...over,
    });
    logger.setTransport(async (events: LogEvent[]) => {
      sent.push(events.map((e) => e.kind));
    });
    return { logger, sent };
  };
  const quiet = { quiet: true } as const;

  it('a tick does not send quiet events alone until they have waited a minute', () => {
    const { logger, sent } = sending();
    const at = Date.now();
    logger.log('info', 'page.open', { target: 'order' }, quiet);
    logger.log('info', 'page.leave', { target: 'order' }, quiet);
    // Twelve ticks: the minute a person spends moving between pages.
    for (let i = 1; i <= 11; i++) logger.tick(at + i * 5_000);
    expect(sent).toEqual([]);
    logger.tick(at + 61_000);
    expect(sent).toEqual([['page.open', 'page.leave']]);
    logger.destroy();
  });

  it('the minute starts again after a send', () => {
    const { logger, sent } = sending();
    logger.log('info', 'page.open', { target: 'order' }, quiet);
    logger.tick(Date.now() + 61_000);
    logger.log('info', 'page.open', { target: 'run' }, quiet);
    logger.tick(Date.now() + 5_000);
    expect(sent).toEqual([['page.open']]);
    logger.destroy();
  });

  it('an event that does not wait takes the quiet ones along at the next tick', () => {
    const { logger, sent } = sending();
    logger.log('info', 'page.open', { target: 'order' }, quiet);
    logger.log('error', 'error', { errorMsg: 'boom' });
    logger.tick();
    expect(sent).toEqual([['page.open', 'error']]);
    // Sent: the next tick has nothing to do.
    logger.tick();
    expect(sent).toHaveLength(1);
    logger.destroy();
  });

  it('many waiting events go without waiting out the minute', () => {
    const { logger, sent } = sending({ quietSendEvents: 3 });
    logger.log('info', 'page.open', { target: 'a' }, quiet);
    logger.log('info', 'page.open', { target: 'b' }, quiet);
    logger.tick();
    expect(sent).toEqual([]);
    logger.log('info', 'page.open', { target: 'c' }, quiet);
    logger.tick();
    expect(sent).toEqual([['page.open', 'page.open', 'page.open']]);
    logger.destroy();
  });

  it('hiding the page sends them at once', () => {
    const { logger, sent } = sending();
    logger.log('info', 'page.open', { target: 'order' }, quiet);
    logger.hide();
    expect(sent).toEqual([['page.open']]);
    logger.destroy();
  });

  it('a send that failed is tried again at the next tick', async () => {
    const sent: string[][] = [];
    let down = true;
    const logger = initLogger({
      appVersion: 'test',
      maxBatchEvents: 200,
      maxBatchBytes: 60_000,
      storage: null,
      flushIntervalMs: 3_600_000,
    });
    logger.setTransport(async (events: LogEvent[]) => {
      if (down) throw new TypeError('Failed to fetch');
      sent.push(events.map((e) => e.kind));
    });
    logger.log('info', 'page.open', { target: 'order' }, quiet);
    await logger.flush();
    down = false;
    logger.tick();
    await Promise.resolve();
    expect(sent).toEqual([['page.open']]);
    logger.destroy();
  });

  it('the app logs its usage events as quiet ones', async () => {
    const source = await Bun.file(new URL('../usage.ts', import.meta.url)).text();
    expect(source).toContain("logger.log('info', kind, event, { quiet: true })");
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
