/**
 * P2-08 (2026-12), review 采购-12: what one pass over the outbox does with
 * each write. Before, a write that failed eight tries was deleted, and a
 * rate limit or a server error counted as a try: ten bad minutes on the
 * server deleted purchases a buyer had recorded offline.
 *
 * The store here is an array; the engine's is IndexedDB.
 */
import { describe, expect, it } from 'bun:test';
import type { OutboxEntry } from '../../idb';
import { HELD_PROBE_MS, MAX_REPLAY_RETRIES } from '../policy';
import { replayQueue, type ReplayDeps, type ReplayReport } from '../replayLoop';

const OWNER = { userId: 'u1', orgId: 'o1' };
const MIN = 60_000;

/** A failure the server answered with this tRPC code. */
const answered = (code: string, message = 'x') =>
  Object.assign(new Error(message), { data: { code } });
const noAnswer = () => new TypeError('Failed to fetch');

function entry(clientSeq: number, procedure: string, input: unknown, more = {}): OutboxEntry {
  return {
    clientSeq,
    procedure,
    input,
    enqueuedAt: 0,
    retries: 0,
    ownerUserId: 'u1',
    ownerOrgId: 'o1',
    ...more,
  };
}
const purchase = (clientSeq: number, skuId: string, more = {}) =>
  entry(clientSeq, 'run.purchaseItem', { runId: 'r1', skuId }, more);

/**
 * A queue and a server. `answers` says how the server answers each write,
 * by clientSeq: an error to throw, or nothing to accept it.
 */
function harness(entries: OutboxEntry[], answers: Record<number, () => unknown> = {}) {
  let now = 1_000_000;
  const sent: number[] = [];
  const reports: ReplayReport[] = [];
  let queue = entries.map((e) => ({ ...e }));
  const deps: ReplayDeps = {
    owner: OWNER,
    now: () => now,
    save: async (e) => {
      queue = queue.map((q) => (q.clientSeq === e.clientSeq ? { ...e } : q));
    },
    remove: async (clientSeq) => {
      queue = queue.filter((q) => q.clientSeq !== clientSeq);
    },
    handlerFor: (procedure) =>
      procedure === 'no.handler'
        ? undefined
        : async (e) => {
            sent.push(e.clientSeq);
            const failure = answers[e.clientSeq]?.();
            if (failure) throw failure;
          },
    isLive: () => false,
    report: (info) => reports.push(info),
  };
  return {
    /** One pass, as a flush makes it. */
    pass: async () => {
      sent.length = 0;
      await replayQueue(
        queue.map((e) => ({ ...e })),
        deps,
      );
    },
    advance: (ms: number) => {
      now += ms;
    },
    sent,
    reports,
    answers,
    left: () => queue.map((e) => e.clientSeq),
    get: (clientSeq: number) => queue.find((e) => e.clientSeq === clientSeq),
  };
}

/** Passes until the write has used up its tries, waiting out each backoff. */
async function failUntilHeld(h: ReturnType<typeof harness>) {
  for (let i = 0; i < MAX_REPLAY_RETRIES; i++) {
    await h.pass();
    h.advance(6 * MIN);
  }
}

describe('replayQueue', () => {
  it('sends the writes in order and removes each that goes through', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'onion'), purchase(3, 'oil')]);
    await h.pass();
    expect(h.sent).toEqual([1, 2, 3]);
    expect(h.left()).toEqual([]);
    expect(h.reports).toEqual([]);
  });

  it('no answer: stops, counts nothing, tries again at once next time', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'onion')], { 1: noAnswer });
    await h.pass();
    expect(h.sent).toEqual([1]);
    expect(h.get(1)).toMatchObject({ retries: 0 });
    expect(h.get(1)?.waits).toBeUndefined();
    await h.pass();
    expect(h.sent).toEqual([1]);
    expect(h.left()).toEqual([1, 2]);
  });

  it('a server that limits requests is waited for, however long, and nothing is lost', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'onion')], {
      1: () => answered('TOO_MANY_REQUESTS'),
    });
    // An hour of it, a pass every 15 seconds.
    for (let i = 0; i < 240; i++) {
      await h.pass();
      h.advance(15_000);
    }
    expect(h.left()).toEqual([1, 2]);
    expect(h.reports).toEqual([]);
    expect(h.get(1)?.heldAt).toBeUndefined();
    expect(h.get(1)?.retries).toBe(0);
    // Tried less and less often, not on every pass.
    expect(h.get(1)!.waits!).toBeLessThan(30);
    // The limit lifts: both go through, in order.
    delete h.answers[1];
    h.advance(6 * MIN);
    await h.pass();
    expect(h.sent).toEqual([1, 2]);
    expect(h.left()).toEqual([]);
  });

  it('a "later" is not asked again on the very next pass', async () => {
    const h = harness([purchase(1, 'rice')], { 1: () => answered('TIMEOUT') });
    await h.pass();
    expect(h.sent).toEqual([1]);
    await h.pass();
    expect(h.sent).toEqual([]);
    h.advance(6_000);
    await h.pass();
    expect(h.sent).toEqual([1]);
  });

  it('a write the server breaks on is held after its tries, not deleted', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'onion')], {
      1: () => answered('INTERNAL_SERVER_ERROR'),
    });
    await failUntilHeld(h);
    expect(h.left()).toContain(1);
    expect(h.get(1)).toMatchObject({ heldWhy: 'failing', retries: MAX_REPLAY_RETRIES });
    expect(h.get(1)?.heldAt).toBeDefined();
    expect(h.reports.map((r) => [r.reason, r.entry.clientSeq])).toEqual([['held', 1]]);
    // The write to another item went on in the same pass.
    expect(h.left()).toEqual([1]);
  });

  it('while a write is still within its tries, nothing overtakes it', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'onion')], {
      1: () => answered('INTERNAL_SERVER_ERROR'),
    });
    await h.pass();
    expect(h.sent).toEqual([1]);
    expect(h.left()).toEqual([1, 2]);
  });

  it('later writes to the same item wait behind a held write; others do not', async () => {
    const h = harness(
      [
        purchase(1, 'rice', { heldAt: 1, heldWhy: 'failing', lastAttemptAt: 1_000_000 }),
        purchase(2, 'rice'),
        purchase(3, 'onion'),
      ],
      { 1: () => answered('INTERNAL_SERVER_ERROR') },
    );
    await h.pass();
    expect(h.sent).toEqual([3]);
    expect(h.left()).toEqual([1, 2]);
  });

  it('a delivery waits behind a held purchase of its run, and the run behind the delivery', async () => {
    const h = harness([
      purchase(1, 'rice', { heldAt: 1, heldWhy: 'failing', lastAttemptAt: 1_000_000 }),
      entry(2, 'run.deliverToStore', { runId: 'r1', storeId: 'st' }),
      purchase(3, 'onion'),
      entry(4, 'order.adjustItem', { storeId: 'st', skuId: 'onion', qty: '1' }),
    ]);
    await h.pass();
    expect(h.sent).toEqual([4]);
    expect(h.left()).toEqual([1, 2, 3]);
  });

  it('a held write is tried again after half an hour, and what waited follows it', async () => {
    const h = harness([
      purchase(1, 'rice', { heldAt: 1, heldWhy: 'failing', lastAttemptAt: 1_000_000 }),
      purchase(2, 'rice'),
    ]);
    h.advance(HELD_PROBE_MS - MIN);
    await h.pass();
    expect(h.sent).toEqual([]);
    h.advance(MIN);
    await h.pass();
    expect(h.sent).toEqual([1, 2]);
    expect(h.left()).toEqual([]);
  });

  it('a held write that fails its try stays held and holds nothing else up', async () => {
    const h = harness(
      [
        purchase(1, 'rice', { heldAt: 1, heldWhy: 'failing', lastAttemptAt: 0, retries: 8 }),
        purchase(2, 'onion'),
      ],
      { 1: () => answered('INTERNAL_SERVER_ERROR') },
    );
    h.advance(HELD_PROBE_MS);
    await h.pass();
    expect(h.sent).toEqual([1, 2]);
    expect(h.left()).toEqual([1]);
    expect(h.get(1)?.lastAttemptAt).toBe(1_000_000 + HELD_PROBE_MS);
    // Not reported again: it was already held.
    expect(h.reports).toEqual([]);
  });

  it('a retry the person asked for sends a held write at once', async () => {
    // retryHeld (engine.ts) clears lastAttemptAt.
    const h = harness([purchase(1, 'rice', { heldAt: 1, heldWhy: 'after-refusal' })]);
    await h.pass();
    expect(h.sent).toEqual([1]);
    expect(h.left()).toEqual([]);
  });

  it('a write the server refuses is removed with the reason, as before', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'onion')], {
      1: () => answered('PRECONDITION_FAILED', 'run.errors.runFrozen'),
    });
    await h.pass();
    expect(h.left()).toEqual([]);
    expect(h.reports).toHaveLength(1);
    expect(h.reports[0]).toMatchObject({ reason: 'rejected', message: 'run.errors.runFrozen' });
    expect(h.reports[0]?.entry.clientSeq).toBe(1);
  });

  it('after a refusal, later writes to the same item are held for the person', async () => {
    const h = harness([purchase(1, 'rice'), purchase(2, 'rice'), purchase(3, 'onion')], {
      1: () => answered('FORBIDDEN', 'auth.errors.forbidden'),
    });
    await h.pass();
    // The refused one is gone, the other item went through, and the later
    // write to the refused item was not sent.
    expect(h.sent).toEqual([1, 3]);
    expect(h.left()).toEqual([2]);
    expect(h.get(2)).toMatchObject({ heldWhy: 'after-refusal' });
    // It is not tried on its own, however long it waits.
    h.advance(24 * 60 * MIN);
    await h.pass();
    expect(h.sent).toEqual([]);
    expect(h.left()).toEqual([2]);
  });

  it("someone else's write is left alone, and a week later removed", async () => {
    const theirs = purchase(1, 'rice', { ownerUserId: 'u2' });
    const h = harness([theirs, purchase(2, 'onion')]);
    await h.pass();
    expect(h.sent).toEqual([2]);
    expect(h.left()).toEqual([1]);
    h.advance(8 * 24 * 60 * MIN);
    await h.pass();
    expect(h.left()).toEqual([]);
    expect(h.reports).toEqual([]);
  });

  it('a write no handler can send is kept (C1), and reported when it goes stale', async () => {
    const h = harness([entry(1, 'no.handler', {}), purchase(2, 'onion')]);
    await h.pass();
    expect(h.sent).toEqual([2]);
    expect(h.left()).toEqual([1]);
    h.advance(8 * 24 * 60 * MIN);
    await h.pass();
    expect(h.left()).toEqual([]);
    expect(h.reports.map((r) => r.reason)).toEqual(['stale']);
  });

  it('a write its page is sending right now stops the pass', async () => {
    const entries = [purchase(1, 'rice'), purchase(2, 'onion')];
    const sent: number[] = [];
    await replayQueue(entries, {
      owner: OWNER,
      now: () => 1,
      save: async () => undefined,
      remove: async () => undefined,
      handlerFor: () => async (e) => {
        sent.push(e.clientSeq);
      },
      isLive: (clientSeq) => clientSeq === 1,
      report: () => undefined,
    });
    expect(sent).toEqual([]);
  });

  // The night the issue describes: the server answers every write with an
  // error for a quarter of an hour, then recovers.
  it('a quarter of an hour of server errors loses nothing', async () => {
    const all = [purchase(1, 'rice'), purchase(2, 'onion'), purchase(3, 'oil')];
    const down = () => answered('INTERNAL_SERVER_ERROR');
    const h = harness(all, { 1: down, 2: down, 3: down });
    for (let i = 0; i < 60; i++) {
      await h.pass();
      h.advance(15_000);
    }
    expect(h.left()).toEqual([1, 2, 3]);
    expect(h.reports.every((r) => r.reason === 'held')).toBe(true);
    // Recovered. What is still in line goes through on the next pass; what
    // was held, on its own try within half an hour, or when asked.
    delete h.answers[1];
    delete h.answers[2];
    delete h.answers[3];
    h.advance(HELD_PROBE_MS);
    await h.pass();
    expect(h.left()).toEqual([]);
  });
});
