/**
 * Tests for the offline outbox's rules (policy.ts) and handler registry.
 *
 * The engine (engine.ts) wires IndexedDB and connectivity events, which is
 * hard to drive headless. The decisions that carry the risk are pure
 * functions, pinned here (same pattern as useScrollTapSuppression):
 *
 *   - classifyEntry: the C1 data-loss regression guard. A queued financial
 *     write with no replay handler must NOT be deleted on sight; only
 *     genuinely stale (retired-bundle) entries may be discarded.
 *   - classifyReplayError: terminal server rejections vs transient retries.
 */
import { describe, it, expect } from 'bun:test';
import {
  classifyEntry,
  classifyReplayError,
  countsTowardGiveUp,
  heldProbeDue,
  heldSeqs,
  isOwnEntry,
  isRetryDue,
  samePendingWrites,
  saysLater,
  shouldGiveUp,
  staysQueued,
  trpcErrorCode,
  waitsBehind,
  writeTarget,
  HELD_PROBE_MS,
  MAX_OVERRIDE_RETRIES,
  MAX_REPLAY_RETRIES,
} from '../policy';
import { hasReplayHandler, registerReplayHandlers } from '../engine';

/** A failure the server answered with this tRPC code. */
const answered = (code: string) => Object.assign(new Error('x'), { data: { code } });

const DAY = 24 * 60 * 60 * 1000;
const TTL = 7 * DAY;

describe('classifyEntry', () => {
  it('replays when a live handler is registered', () => {
    expect(classifyEntry(true, 0)).toBe('replay');
    expect(classifyEntry(true, 999 * DAY)).toBe('replay'); // age is irrelevant when replayable
  });

  it('SKIPS (never deletes) an unrecognised entry that is still fresh — the C1 fix', () => {
    // A purchase queued on RunPage, then the user switches to OrderPage
    // (which doesn't register run.purchaseItem) and reconnects. The entry
    // must be kept, not destroyed.
    expect(classifyEntry(false, 0)).toBe('skip');
    expect(classifyEntry(false, 1 * DAY)).toBe('skip');
    expect(classifyEntry(false, TTL)).toBe('skip'); // exactly at TTL is not yet expired
  });

  it('expires an unrecognised entry only once it is older than the TTL', () => {
    expect(classifyEntry(false, TTL + 1)).toBe('expire');
    expect(classifyEntry(false, 30 * DAY)).toBe('expire');
  });

  it('honours a custom TTL', () => {
    expect(classifyEntry(false, 500, 1000)).toBe('skip');
    expect(classifyEntry(false, 1500, 1000)).toBe('expire');
  });
});

describe('classifyReplayError', () => {
  it('drops on terminal rejections that can never succeed on retry', () => {
    expect(classifyReplayError('CONFLICT')).toBe('drop');
    expect(classifyReplayError('BAD_REQUEST')).toBe('drop');
    expect(classifyReplayError('NOT_FOUND')).toBe('drop');
    // H3: these two used to retry forever and head-of-line-block the queue.
    expect(classifyReplayError('PRECONDITION_FAILED')).toBe('drop'); // runFrozen
    expect(classifyReplayError('FORBIDDEN')).toBe('drop');
  });

  it('retries on transient / unknown failures (incl. no code)', () => {
    expect(classifyReplayError(undefined)).toBe('retry');
    expect(classifyReplayError('INTERNAL_SERVER_ERROR')).toBe('retry');
    expect(classifyReplayError('TIMEOUT')).toBe('retry');
    expect(classifyReplayError('TOO_MANY_REQUESTS')).toBe('retry');
  });

  it('does NOT drop on UNAUTHORIZED — a re-login lets a later flush succeed', () => {
    expect(classifyReplayError('UNAUTHORIZED')).toBe('retry');
  });

  // 2026-10-21 audit CA-25: a seq collision on the shared draft is not
  // the queued edit's fault — retry it a bounded number of times.
  it('retries order.adjustItem / setSessionExtras CONFLICT up to the override cap', () => {
    for (const proc of ['order.adjustItem', 'order.setSessionExtras']) {
      expect(classifyReplayError('CONFLICT', proc, 0)).toBe('retry');
      expect(classifyReplayError('CONFLICT', proc, MAX_OVERRIDE_RETRIES - 1)).toBe('retry');
      expect(classifyReplayError('CONFLICT', proc, MAX_OVERRIDE_RETRIES)).toBe('drop');
    }
  });

  // R2 (2026-10-30): a run's writes share one stream, so a replay that
  // races another writer is not at fault either — retry it, bounded.
  it('retries queued run writes on CONFLICT up to the override cap', () => {
    for (const proc of ['run.purchaseItem', 'run.confirmStore', 'run.deliverToStore']) {
      expect(classifyReplayError('CONFLICT', proc, 0)).toBe('retry');
      expect(classifyReplayError('CONFLICT', proc, MAX_OVERRIDE_RETRIES)).toBe('drop');
    }
  });

  it('keeps every other procedure / code on the default rule', () => {
    expect(classifyReplayError('CONFLICT', 'run.cancel', 0)).toBe('drop');
    expect(classifyReplayError('PRECONDITION_FAILED', 'run.purchaseItem', 0)).toBe('drop');
    // The stale-offline-edit refusal is terminal for adjustItem.
    expect(classifyReplayError('PRECONDITION_FAILED', 'order.adjustItem', 0)).toBe('drop');
    expect(classifyReplayError('BAD_REQUEST', 'order.adjustItem', 0)).toBe('drop');
    expect(classifyReplayError(undefined, 'order.adjustItem', 5)).toBe('retry');
  });
});

describe('shouldGiveUp', () => {
  it('keeps retrying below the cap', () => {
    expect(shouldGiveUp(0)).toBe(false);
    expect(shouldGiveUp(MAX_REPLAY_RETRIES - 1)).toBe(false);
  });

  it('gives up at or beyond the cap', () => {
    expect(shouldGiveUp(MAX_REPLAY_RETRIES)).toBe(true);
    expect(shouldGiveUp(MAX_REPLAY_RETRIES + 5)).toBe(true);
  });

  it('honours a custom cap', () => {
    expect(shouldGiveUp(2, 3)).toBe(false);
    expect(shouldGiveUp(3, 3)).toBe(true);
  });
});

describe('isOwnEntry', () => {
  const u1InA = { userId: 'u1', orgId: 'orgA' };

  it('replays an entry only for the user who queued it', () => {
    expect(isOwnEntry({ ownerUserId: 'u1', ownerOrgId: 'orgA' }, u1InA)).toBe(true);
    expect(isOwnEntry({ ownerUserId: 'u1', ownerOrgId: 'orgA' }, { ...u1InA, userId: 'u2' })).toBe(
      false,
    );
  });

  // COREWEB2-03: the same person in another organisation. Replayed there,
  // the write's ids do not exist, the refusal is "terminal" and the write
  // was deleted.
  it('replays an entry only in the organisation it was made in', () => {
    expect(isOwnEntry({ ownerUserId: 'u1', ownerOrgId: 'orgA' }, { ...u1InA, orgId: 'orgB' })).toBe(
      false,
    );
  });

  it('replays nothing while signed out', () => {
    const out = { userId: undefined, orgId: undefined };
    expect(isOwnEntry({ ownerUserId: 'u1', ownerOrgId: 'orgA' }, out)).toBe(false);
    expect(isOwnEntry({}, out)).toBe(false);
  });

  it('keeps replaying entries queued before ownership was recorded', () => {
    expect(isOwnEntry({}, u1InA)).toBe(true);
    // Queued after the person was recorded but before the organisation.
    expect(isOwnEntry({ ownerUserId: 'u1' }, u1InA)).toBe(true);
    expect(isOwnEntry({ ownerUserId: 'u2' }, u1InA)).toBe(false);
  });
});

describe('countsTowardGiveUp', () => {
  it('does not blame the entry for a lost request, a lapsed session or a server that is down', () => {
    expect(countsTowardGiveUp(undefined)).toBe(false);
    expect(countsTowardGiveUp('UNAUTHORIZED')).toBe(false);
    expect(countsTowardGiveUp('SERVICE_UNAVAILABLE')).toBe(false);
  });

  it('counts a failure that is about the write', () => {
    expect(countsTowardGiveUp('INTERNAL_SERVER_ERROR')).toBe(true);
    expect(countsTowardGiveUp('PAYLOAD_TOO_LARGE')).toBe(true);
  });

  // P2-08 (2026-12): ten minutes of rate limiting deleted purchases
  // recorded offline.
  it('does not count a server that says "later"', () => {
    for (const code of ['TOO_MANY_REQUESTS', 'TIMEOUT', 'BAD_GATEWAY', 'GATEWAY_TIMEOUT']) {
      expect(countsTowardGiveUp(code)).toBe(false);
      expect(saysLater(answered(code))).toBe(true);
      // A live send answered so keeps its entry for the replay.
      expect(staysQueued(answered(code))).toBe(true);
    }
  });

  it('"later" is an answer: no answer and a lapsed session are not', () => {
    expect(saysLater(new TypeError('Failed to fetch'))).toBe(false);
    expect(saysLater(answered('UNAUTHORIZED'))).toBe(false);
    expect(saysLater(answered('INTERNAL_SERVER_ERROR'))).toBe(false);
    expect(saysLater(answered('CONFLICT'))).toBe(false);
  });
});

describe('held writes (P2-08)', () => {
  const MIN = 60_000;

  it('one that kept failing is tried again every half hour', () => {
    const held = { heldWhy: 'failing' as const, lastAttemptAt: 1_000_000 };
    expect(heldProbeDue(held, 1_000_000 + 29 * MIN)).toBe(false);
    expect(heldProbeDue(held, 1_000_000 + HELD_PROBE_MS)).toBe(true);
  });

  it('one held after a refusal waits for the person', () => {
    const held = { heldWhy: 'after-refusal' as const, lastAttemptAt: 1_000_000 };
    expect(heldProbeDue(held, 1_000_000 + 24 * 60 * MIN)).toBe(false);
  });

  it('a retry the person asked for is due at once', () => {
    expect(heldProbeDue({ heldWhy: 'after-refusal' }, 0)).toBe(true);
    expect(heldProbeDue({ heldWhy: 'failing' }, 0)).toBe(true);
  });
});

describe('writeTarget (P2-08)', () => {
  const of = (procedure: string, input: unknown, clientSeq = 1) =>
    writeTarget({ clientSeq, procedure, input });

  it('a purchase is aimed at its item in its run', () => {
    expect(of('run.purchaseItem', { runId: 'r1', skuId: 's1', actualQty: '2' })).toEqual({
      scope: 'run:r1',
      item: 's1',
    });
    expect(of('run.confirmStoreItem', { runId: 'r1', storeId: 'st', skuId: 's1' })).toEqual({
      scope: 'run:r1',
      item: 's1',
    });
  });

  it('a delivery or a confirmation is about the whole run', () => {
    expect(of('run.deliverToStore', { runId: 'r1', storeId: 'st' })).toEqual({
      scope: 'run:r1',
      item: null,
    });
    expect(of('run.markStoreItemsOk', { runId: 'r1', storeId: 'st', skuIds: ['a'] })).toEqual({
      scope: 'run:r1',
      item: null,
    });
  });

  it('an expense is on its own', () => {
    const a = of('run.addExpense', { runId: 'r1', amount: '1' }, 7);
    const b = of('run.addExpense', { runId: 'r1', amount: '1' }, 8);
    expect(a).toEqual({ scope: 'run:r1', item: '#7' });
    expect(waitsBehind(b, [a!])).toBe(false);
  });

  it('an order change is aimed at its product in its store', () => {
    expect(of('order.adjustItem', { storeId: 'st', skuId: 's1', qty: '2' })).toEqual({
      scope: 'order:st',
      item: 's1',
    });
    expect(of('order.setSessionExtras', { storeId: 'st', extras: [] })).toEqual({
      scope: 'order:st',
      item: 'extras',
    });
    expect(of('order.markExtraStatus', { sessionId: 'se', extraIndex: 2 })).toEqual({
      scope: 'order:se',
      item: 'extra:2',
    });
  });

  it('an input that names neither a run nor an order has no target', () => {
    expect(of('something.else', { note: 'x' })).toBeNull();
    expect(of('something.else', null)).toBeNull();
    expect(of('something.else', 'text')).toBeNull();
  });
});

describe('waitsBehind (P2-08)', () => {
  const rice = { scope: 'run:r1', item: 'rice' };
  const wholeRun = { scope: 'run:r1', item: null };

  it('a write to the same item of the same run waits', () => {
    expect(waitsBehind({ scope: 'run:r1', item: 'rice' }, [rice])).toBe(true);
  });

  it('another item, or the same item of another run, does not', () => {
    expect(waitsBehind({ scope: 'run:r1', item: 'onion' }, [rice])).toBe(false);
    expect(waitsBehind({ scope: 'run:r2', item: 'rice' }, [rice])).toBe(false);
  });

  it('a write about the whole run waits behind any held write of the run', () => {
    expect(waitsBehind(wholeRun, [rice])).toBe(true);
  });

  it('and every write of the run waits behind a held write about the whole run', () => {
    expect(waitsBehind({ scope: 'run:r1', item: 'onion' }, [wholeRun])).toBe(true);
    expect(waitsBehind({ scope: 'run:r2', item: 'onion' }, [wholeRun])).toBe(false);
  });

  it('a write without a target waits for nothing', () => {
    expect(waitsBehind(null, [rice, wholeRun])).toBe(false);
  });
});

describe('heldSeqs (P2-08)', () => {
  const purchase = (clientSeq: number, skuId: string, heldAt?: number) => ({
    clientSeq,
    procedure: 'run.purchaseItem',
    input: { runId: 'r1', skuId },
    ...(heldAt !== undefined ? { heldAt } : {}),
  });

  it('nothing held: nothing', () => {
    expect([...heldSeqs([purchase(1, 'rice'), purchase(2, 'onion')])]).toEqual([]);
  });

  it('the held write and the later writes to the same item', () => {
    const seqs = heldSeqs([
      purchase(1, 'rice', 5),
      purchase(2, 'onion'),
      purchase(3, 'rice'),
      purchase(4, 'onion'),
    ]);
    expect([...seqs]).toEqual([1, 3]);
  });

  it('a waiting delivery keeps everything after it in the run waiting, in order', () => {
    const seqs = heldSeqs([
      purchase(1, 'rice', 5),
      { clientSeq: 2, procedure: 'run.deliverToStore', input: { runId: 'r1', storeId: 'st' } },
      purchase(3, 'onion'),
      { clientSeq: 4, procedure: 'order.adjustItem', input: { storeId: 'st', skuId: 'onion' } },
    ]);
    expect([...seqs]).toEqual([1, 2, 3]);
  });
});

describe('samePendingWrites (P2-08)', () => {
  const write = (clientSeq: number, held?: boolean) => ({
    clientSeq,
    procedure: 'run.purchaseItem',
    input: {},
    enqueuedAt: 0,
    ...(held ? { held } : {}),
  });

  it('the same writes in the same state', () => {
    expect(samePendingWrites([write(1), write(2)], [write(1), write(2)])).toBe(true);
  });

  it('a write that became held is a change', () => {
    expect(samePendingWrites([write(1)], [write(1, true)])).toBe(false);
    expect(samePendingWrites([write(1, true)], [write(1, true)])).toBe(true);
  });
});

describe('staysQueued (COREWEB2-02)', () => {
  it('keeps a write that got no answer, or an answer about the session', () => {
    expect(staysQueued(new TypeError('Failed to fetch'))).toBe(true);
    expect(staysQueued(answered('UNAUTHORIZED'))).toBe(true);
  });

  it('lets go of one the server refused', () => {
    expect(staysQueued(answered('BAD_REQUEST'))).toBe(false);
    expect(staysQueued(answered('CONFLICT'))).toBe(false);
    expect(staysQueued(answered('FORBIDDEN'))).toBe(false);
  });

  it('reads the code only from a tRPC answer', () => {
    expect(trpcErrorCode(answered('NOT_FOUND'))).toBe('NOT_FOUND');
    expect(trpcErrorCode(new Error('x'))).toBeUndefined();
    expect(trpcErrorCode(undefined)).toBeUndefined();
  });
});

describe('isRetryDue', () => {
  const now = 1_000_000;

  it('tries a fresh entry immediately', () => {
    expect(isRetryDue(0, undefined, now)).toBe(true);
  });

  it('waits longer after each counted failure, up to five minutes', () => {
    expect(isRetryDue(1, now - 4_000, now)).toBe(false);
    expect(isRetryDue(1, now - 5_000, now)).toBe(true);
    expect(isRetryDue(3, now - 19_000, now)).toBe(false);
    expect(isRetryDue(3, now - 20_000, now)).toBe(true);
    expect(isRetryDue(7, now - 299_000, now)).toBe(false);
    expect(isRetryDue(7, now - 300_000, now)).toBe(true);
  });

  it('eight flushes in a row cannot spend the retry budget', () => {
    let retries = 1;
    for (let flush = 0; flush < MAX_REPLAY_RETRIES; flush++) {
      if (isRetryDue(retries, now, now + flush * 500)) retries += 1;
    }
    expect(retries).toBe(1);
  });
});

describe('registerReplayHandlers (CMP-FE-3)', () => {
  it('registers app-wide handlers and removes only its own on cleanup', async () => {
    const mine = async () => {};
    const other = async () => {};
    const release = registerReplayHandlers({ 'test.one': mine, 'test.two': mine });
    let releaseOther = () => {};
    try {
      expect(hasReplayHandler('test.one')).toBe(true);
      // A later registration of the same procedure wins and survives the
      // first one's cleanup.
      releaseOther = registerReplayHandlers({ 'test.two': other });
      release();
      expect(hasReplayHandler('test.one')).toBe(false);
      expect(hasReplayHandler('test.two')).toBe(true);
      releaseOther();
      expect(hasReplayHandler('test.two')).toBe(false);
    } finally {
      // The handlers are app-wide: a failed assertion must not leave them
      // for the tests after it (TEST3-07). Releasing twice is a no-op.
      release();
      releaseOther();
    }
  });
});

describe('samePendingWrites (P-3: no re-render when the outbox is unchanged)', () => {
  const w = (clientSeq: number) => ({ clientSeq, procedure: 'p', input: {}, enqueuedAt: 1 });

  it('two empty reads are the same, so the old [] is kept', () => {
    expect(samePendingWrites([], [])).toBe(true);
  });

  it('same clientSeqs in the same order are the same', () => {
    expect(samePendingWrites([w(1), w(2)], [w(1), w(2)])).toBe(true);
  });

  it('an added, removed or replaced entry is a change', () => {
    expect(samePendingWrites([w(1)], [w(1), w(2)])).toBe(false);
    expect(samePendingWrites([w(1), w(2)], [w(2)])).toBe(false);
    expect(samePendingWrites([w(1)], [w(3)])).toBe(false);
  });
});
