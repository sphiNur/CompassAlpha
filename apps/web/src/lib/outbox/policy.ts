/**
 * The offline outbox's rules, as pure functions: whose entry it is, when a
 * failed one is tried again, and what a failure means for it (drop it or
 * try again). engine.ts applies them; pages use hooks/useOfflineQueue.ts.
 *
 * Review COREWEB2-14 (2026-11-11): split out of hooks/useOfflineQueue.ts,
 * which held the whole engine.
 */
import type { OutboxEntry } from '../idb';
import { isLikelyNetworkError, notAnApiAnswerStatus } from '../networkError';
import type { ReplayedProcedure } from './replayHandlers';

/** Who is signed in now: the person and the organisation they work in. */
export interface OutboxOwner {
  userId: string | undefined;
  orgId: string | undefined;
}

/**
 * How long an entry this session cannot replay is kept: one queued by
 * someone else on this device (or in another organisation), kept for
 * their own session, or one whose procedure has no replay handler. Every
 * procedure this bundle queues has one from app start (CMP-FE-3), so such
 * an entry was queued by another version of the app. Past this age either
 * kind is discarded, so it cannot stay in the queue for ever.
 *
 * Review COREWEB2-23: this used to say the owning page was "not mounted
 * yet", from before the handlers were registered at app level.
 */
const STALE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Should the signed-in session replay this entry? Only its author, in the
 * organisation it was made in. A field the entry lacks (queued before it
 * was recorded) does not count against it, as before.
 */
export function isOwnEntry(
  entry: Pick<OutboxEntry, 'ownerUserId' | 'ownerOrgId'>,
  owner: OutboxOwner,
): boolean {
  if (!owner.userId) return false;
  if (entry.ownerUserId !== undefined && entry.ownerUserId !== owner.userId) return false;
  return entry.ownerOrgId === undefined || entry.ownerOrgId === owner.orgId;
}

/** The tRPC error code of a failed call, if the server answered with one. */
export function trpcErrorCode(err: unknown): string | undefined {
  return (err as { data?: { code?: string } } | undefined)?.data?.code;
}

/**
 * Does a write-ahead send that failed leave its entry queued? The
 * replay's rule (countsTowardGiveUp): no answer, or an answer about the
 * session rather than the write. Pages keep such a change on screen.
 *
 * COREWEB2-02 (2026-11-09): the send used to delete the entry on
 * UNAUTHORIZED (the refresh token was refused; the person is signed in
 * again at once), which the replay deliberately keeps.
 */
export function staysQueued(err: unknown): boolean {
  return isLikelyNetworkError(err) || !countsTowardGiveUp(trpcErrorCode(err));
}

/**
 * Answers that are about the server, not about the write: its database
 * could not be reached (COREAPI-15), it is limiting requests, it timed
 * out, or a gateway could not reach it. The write waits its turn and is
 * tried again; such an answer never moves it toward being held.
 *
 * P2-08 (2026-12): a rate limit and a time-out used to count, so ten
 * minutes of either deleted a purchase recorded offline.
 */
const LATER_CODES: ReadonlySet<string> = new Set([
  'SERVICE_UNAVAILABLE',
  'TOO_MANY_REQUESTS',
  'TIMEOUT',
  'BAD_GATEWAY',
  'GATEWAY_TIMEOUT',
  'CLIENT_CLOSED_REQUEST',
]);

/**
 * Does this failure say anything about the entry itself? No code means
 * the request never got an answer, UNAUTHORIZED is about the session, and
 * the LATER_CODES about the server. None is a reason to move an entry
 * toward being held.
 */
export function countsTowardGiveUp(code: string | undefined): boolean {
  return code !== undefined && code !== 'UNAUTHORIZED' && !LATER_CODES.has(code);
}

/**
 * Did the server (or what stands in front of it) answer "later"? Then the
 * next try waits longer each time (`waits`, isRetryDue): a flush runs on
 * every new write, and asking a server that limits requests again at once
 * keeps it limiting. No answer at all is not this: that is a phone
 * without a connection, tried again the moment it has one.
 */
export function saysLater(err: unknown): boolean {
  const code = trpcErrorCode(err);
  if (code !== undefined) return LATER_CODES.has(code);
  const status = notAnApiAnswerStatus(err);
  return status !== undefined && (status === 408 || status === 429 || status >= 500);
}

/**
 * Does a replay failure move its entry toward being held? As
 * countsTowardGiveUp, and also when something in front of the api
 * answered with an error page (NotAnApiAnswerError): a 413 or a firewall
 * 403 will refuse the entry every time, and it used to hold the whole
 * queue behind it for good, retried every 15 s with no backoff. 408, 429
 * and a 5xx page (the tunnel to the server is down) say "later", not
 * "never": those stay in line.
 */
export function replayCountsTowardGiveUp(err: unknown): boolean {
  const code = trpcErrorCode(err);
  if (code !== undefined) return countsTowardGiveUp(code);
  return notAnApiAnswerStatus(err) !== undefined && !saysLater(err);
}

const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 5 * 60_000;

/**
 * Has enough time passed to try a previously failed entry again? Flushes
 * run often (every new write, reconnecting, coming back to the app, a
 * 15-second timer), and without a wait a server outage used up the whole
 * retry budget in seconds.
 */
export function isRetryDue(
  retries: number,
  lastAttemptAt: number | undefined,
  now: number,
): boolean {
  if (retries === 0 || lastAttemptAt === undefined) return true;
  const wait = Math.min(RETRY_BASE_MS * 2 ** (retries - 1), RETRY_MAX_MS);
  return now - lastAttemptAt >= wait;
}

export type EntryAction = 'replay' | 'skip' | 'expire';

/**
 * Decide what flush() should do with a queued entry. Pure so the C1
 * regression (unknown procedure must NOT be deleted on sight) can be
 * pinned in a unit test without a DOM/IDB harness.
 *   - live handler present            → 'replay'
 *   - no handler, still fresh          → 'skip'  (kept: see STALE_TTL_MS)
 *   - no handler, older than TTL       → 'expire' (discarded)
 */
export function classifyEntry(
  hasHandler: boolean,
  ageMs: number,
  staleTtlMs: number = STALE_TTL_MS,
): EntryAction {
  if (hasHandler) return 'replay';
  return ageMs > staleTtlMs ? 'expire' : 'skip';
}

export type ReplayErrorAction = 'drop' | 'retry';

/**
 * Per-procedure exceptions to classifyReplayError's terminal codes
 * (2026-10-21 audit CA-25). order.adjustItem / order.setSessionExtras CONFLICT is the
 * (streamId, seq) collision of two writers on the same draft — nothing
 * is wrong with the queued change, and on replay it typically collides
 * with the user's own live taps (or a second tab) landing at the same
 * moment. Dropping it lost a real edit; retry it a couple of times with
 * the usual backoff instead. The cap keeps a genuinely stuck entry from
 * blocking the queue.
 */
export const REPLAY_RETRYABLE_OVERRIDES: {
  readonly [P in ReplayedProcedure]?: ReadonlySet<string>;
} = {
  'order.adjustItem': new Set(['CONFLICT']),
  'order.setSessionExtras': new Set(['CONFLICT']),
  // R2 (2026-10-30): a run has one event stream for every buyer and
  // store, so a replay racing someone else's write was dropped as
  // "rejected" — a real purchase or confirmation lost. The server now
  // retries such races itself; a CONFLICT that still gets through is
  // retried here too, not discarded.
  'run.purchaseItem': new Set(['CONFLICT']),
  'run.markUnavailable': new Set(['CONFLICT']),
  'run.addPurchaserItem': new Set(['CONFLICT']),
  'run.addExpense': new Set(['CONFLICT']),
  'run.deliverToStore': new Set(['CONFLICT']),
  'run.confirmStoreItem': new Set(['CONFLICT']),
  'run.markStoreItemsOk': new Set(['CONFLICT']),
  'run.confirmStore': new Set(['CONFLICT']),
};
/** The same map by any name: a queued entry may come from another bundle. */
const overridesByName: Readonly<Record<string, ReadonlySet<string> | undefined>> =
  REPLAY_RETRYABLE_OVERRIDES;
export const MAX_OVERRIDE_RETRIES = 2;

/**
 * Classify a replay failure (H3). Terminal codes can never succeed on
 * retry, so we drop rather than loop:
 *   - CONFLICT / BAD_REQUEST / NOT_FOUND — bad or superseded input.
 *   - PRECONDITION_FAILED — the run was finished/cancelled (runFrozen);
 *     a queued purchase can never apply. Retrying it forever also
 *     head-of-line-blocks every later queued write — the H3 bug.
 *   - FORBIDDEN — the actor lost permission for this store/action.
 * UNAUTHORIZED is deliberately NOT terminal: authFetch refreshes the token
 * and a later flush (post re-login) can still succeed — dropping a money
 * write just because the 15-minute access token lapsed would be wrong.
 */
export function classifyReplayError(
  code: string | undefined,
  procedure?: string,
  retries = 0,
): ReplayErrorAction {
  if (code !== undefined && procedure !== undefined && overridesByName[procedure]?.has(code)) {
    return retries < MAX_OVERRIDE_RETRIES ? 'retry' : 'drop';
  }
  if (
    code === 'CONFLICT' ||
    code === 'BAD_REQUEST' ||
    code === 'NOT_FOUND' ||
    code === 'PRECONDITION_FAILED' ||
    code === 'FORBIDDEN'
  )
    return 'drop';
  return 'retry';
}

/**
 * Cap on failed tries before an entry is taken out of the line (mirrors
 * the server-side outbox worker's MAX_RETRIES). Stops an endlessly
 * failing entry from blocking the queue for ever. P2-08 (2026-12): such
 * an entry is HELD, not deleted (engine.ts); the name is from before.
 */
export const MAX_REPLAY_RETRIES = 8;

export function shouldGiveUp(retries: number, max: number = MAX_REPLAY_RETRIES): boolean {
  return retries >= max;
}

/**
 * How often a held write that kept failing is tried again on its own. A
 * try that fails leaves it held and holds nothing else up.
 */
export const HELD_PROBE_MS = 30 * 60_000;

/**
 * Is it time to try a held write again without being asked? Only one that
 * kept failing: the server may have been repaired since. One held because
 * an earlier write was refused waits for the person. `lastAttemptAt`
 * absent means the person asked for a retry (engine.ts, retryHeld).
 */
export function heldProbeDue(
  entry: Pick<OutboxEntry, 'heldWhy' | 'lastAttemptAt'>,
  now: number,
): boolean {
  if (entry.lastAttemptAt === undefined) return true;
  return entry.heldWhy !== 'after-refusal' && now - entry.lastAttemptAt >= HELD_PROBE_MS;
}

/**
 * What a queued write is aimed at: the run or the order it belongs to
 * (`scope`), and the thing in it (`item`; null when the write is about
 * the whole scope, such as confirming a delivery).
 */
export interface WriteTarget {
  scope: string;
  item: string | null;
}

/**
 * The target of a queued write, read from its input by field name: an
 * entry may come from another version of the app. Null when the input
 * names neither a run nor an order; such a write waits for nothing and
 * nothing waits for it.
 */
export function writeTarget(
  entry: Pick<OutboxEntry, 'clientSeq' | 'procedure' | 'input'>,
): WriteTarget | null {
  const input = (entry.input && typeof entry.input === 'object' ? entry.input : {}) as Record<
    string,
    unknown
  >;
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : null);
  const runId = text('runId');
  if (runId) {
    // An expense is on its own: it neither waits for an item nor holds one up.
    if (entry.procedure === 'run.addExpense') {
      return { scope: `run:${runId}`, item: `#${entry.clientSeq}` };
    }
    return { scope: `run:${runId}`, item: text('skuId') };
  }
  const order = text('storeId') ?? text('sessionId');
  if (!order) return null;
  const item =
    text('skuId') ??
    (typeof input.extraIndex === 'number'
      ? `extra:${input.extraIndex}`
      : Array.isArray(input.extras)
        ? 'extras'
        : null);
  return { scope: `order:${order}`, item };
}

/**
 * Must `target` wait behind a held write aimed at `held`? In the same run
 * or order, a write to the same item, and any write when either is about
 * the whole scope: a delivery is not confirmed while a purchase of that
 * run is not sent, and nothing follows an unsent confirmation.
 */
export function waitsBehind(target: WriteTarget | null, held: readonly WriteTarget[]): boolean {
  if (!target) return false;
  return held.some(
    (h) =>
      h.scope === target.scope &&
      (h.item === null || target.item === null || h.item === target.item),
  );
}

/** A queued write as a page needs it to show it as pending. */
export type PendingWrite = Pick<OutboxEntry, 'clientSeq' | 'procedure' | 'input' | 'enqueuedAt'> & {
  /**
   * Not being sent on its own any more (P2-08): held, or waiting behind a
   * held write to the same thing. Shown as "could not be sent", with
   * Retry and Discard.
   */
  held?: boolean;
};

/**
 * Same queued writes as before? An entry's clientSeq is unique and its
 * procedure, input and enqueuedAt never change while it is queued (a retry
 * only bumps `retries`), so comparing the clientSeq lists is enough.
 * Used to keep the previous array when the outbox did not change: the
 * backlog timer re-reads the outbox every 15 s, and a new `[]` each time
 * re-rendered every page that overlays pending writes (P-3).
 */
export function samePendingWrites(a: readonly PendingWrite[], b: readonly PendingWrite[]): boolean {
  return (
    a.length === b.length &&
    a.every((e, i) => e.clientSeq === b[i]?.clientSeq && !!e.held === !!b[i]?.held)
  );
}

/**
 * Which of these queued writes are not being sent on their own: the held
 * ones, and those waiting behind a held write to the same thing. Entries
 * oldest first.
 */
export function heldSeqs(
  entries: ReadonlyArray<Pick<OutboxEntry, 'clientSeq' | 'procedure' | 'input' | 'heldAt'>>,
): Set<number> {
  const held: WriteTarget[] = [];
  const seqs = new Set<number>();
  for (const entry of entries) {
    const target = writeTarget(entry);
    // One that waits is waited behind in turn, so nothing overtakes it.
    if (entry.heldAt !== undefined || waitsBehind(target, held)) {
      seqs.add(entry.clientSeq);
      if (target) held.push(target);
    }
  }
  return seqs;
}
