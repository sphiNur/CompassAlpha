/**
 * One pass over the outbox: what flushOutbox (engine.ts) does with each
 * queued write, apart from where the writes are kept and how one is sent.
 * Those come in as `deps`, so the rules can be tested with an array for a
 * store (the engine's own is IndexedDB).
 *
 * P2-08 (2026-12), review 采购-12. A write that failed eight tries was
 * deleted, and a rate limit or a server error counted as a try: ten bad
 * minutes on the server deleted purchases a buyer had recorded offline,
 * with a notice that left no trace once dismissed. Now:
 *
 *   - no answer, or signed out      → wait; nothing is counted (as before)
 *   - the server says "later"       → wait, longer each time; never held,
 *     (rate limit, time-out, 5xx      never deleted
 *     from a gateway)
 *   - the write itself keeps        → after MAX_REPLAY_RETRIES it is HELD:
 *     failing (the server broke       kept, out of the line, tried again
 *     on it, a proxy refused it)      now and then and when asked
 *   - the server refuses it         → deleted, with a notice saying why
 *     (a business rule)               (as before); later writes to the
 *                                     same thing are held for the person
 *
 * A held write does not hold the line: writes to other things go on.
 * Writes to the same thing wait behind it (policy.ts, waitsBehind), so
 * nothing is applied on top of a change that never arrived.
 */
import type { OutboxEntry } from '../idb';
import {
  classifyEntry,
  classifyReplayError,
  heldProbeDue,
  isOwnEntry,
  isRetryDue,
  replayCountsTowardGiveUp,
  saysLater,
  shouldGiveUp,
  trpcErrorCode,
  waitsBehind,
  writeTarget,
  type OutboxOwner,
  type WriteTarget,
} from './policy';

/** Why a queued write was removed, or taken out of the line. */
export type ReplayReport =
  /** The server refused it: removed. `message` is the server's reason. */
  | { reason: 'rejected'; entry: OutboxEntry; message?: string }
  /** No version of the app here can send it, and it is a week old: removed. */
  | { reason: 'stale'; entry: OutboxEntry }
  /** It kept failing: kept, out of the line (`entry.heldWhy` is 'failing'). */
  | { reason: 'held'; entry: OutboxEntry };

export interface ReplayDeps {
  owner: OutboxOwner;
  now: () => number;
  /** Put an entry back, changed. */
  save: (entry: OutboxEntry) => Promise<void>;
  remove: (clientSeq: number) => Promise<void>;
  /** The handler that sends this procedure, if this version of the app has one. */
  handlerFor: (procedure: string) => ((entry: OutboxEntry) => Promise<void>) | undefined;
  /** Is its page sending it right now (write-ahead)? */
  isLive: (clientSeq: number) => boolean;
  report: (info: ReplayReport) => void;
}

/** The server's reason for refusing, when it gave one. */
function refusalMessage(err: unknown): string | undefined {
  const message = (err as { message?: unknown } | undefined)?.message;
  return typeof message === 'string' ? message : undefined;
}

/**
 * Replays `entries` (oldest first) once. Entries are changed in place as
 * they are saved, so the caller's list is current afterwards.
 */
export async function replayQueue(entries: OutboxEntry[], deps: ReplayDeps): Promise<void> {
  /** Targets of the writes that stay behind: held, or waiting for one. */
  const behind: WriteTarget[] = [];
  const stayBehind = (target: WriteTarget | null) => {
    if (target) behind.push(target);
  };
  /** After a refusal: the later writes to the same thing wait for the person. */
  const holdFollowers = async (refused: OutboxEntry, from: number) => {
    const target = writeTarget(refused);
    if (!target) return;
    for (const later of entries.slice(from)) {
      if (later.heldAt !== undefined || !isOwnEntry(later, deps.owner)) continue;
      if (deps.isLive(later.clientSeq)) continue;
      if (!waitsBehind(writeTarget(later), [target])) continue;
      later.heldAt = deps.now();
      later.heldWhy = 'after-refusal';
      // Tried only when the person asks (heldProbeDue reads this).
      later.lastAttemptAt = deps.now();
      await deps.save(later);
    }
  };

  for (const [index, entry] of entries.entries()) {
    const ageMs = deps.now() - entry.enqueuedAt;
    if (!isOwnEntry(entry, deps.owner)) {
      // Queued by someone else on this device, or by this person in
      // another organisation (COREWEB2-03). Never send it under this
      // session, where its ids do not exist and the refusal would delete
      // it; keep it for its own session unless it has gone stale.
      if (classifyEntry(false, ageMs) === 'expire') await deps.remove(entry.clientSeq);
      continue;
    }
    // Its page is sending it right now (write-ahead): stop, so it is
    // neither sent twice nor overtaken by a later write.
    if (deps.isLive(entry.clientSeq)) break;
    const send = deps.handlerFor(entry.procedure);
    if (!send) {
      // No handler for this procedure. Do NOT delete on sight — that was
      // the C1 data-loss bug. Since CMP-FE-3 every procedure has an
      // app-level handler, so this is an entry from another bundle; leave
      // it for a later flush. Only discard entries old enough to be from
      // a retired bundle, so a truly orphaned entry can't loop forever.
      if (classifyEntry(false, ageMs) === 'expire') {
        await deps.remove(entry.clientSeq);
        deps.report({ reason: 'stale', entry });
      }
      continue;
    }
    const target = writeTarget(entry);

    if (entry.heldAt !== undefined) {
      // Out of the line. Tried again now and then, or when the person
      // asks; whatever happens, the writes after it are not held up.
      if (!heldProbeDue(entry, deps.now())) {
        stayBehind(target);
        continue;
      }
      try {
        await send(entry);
        await deps.remove(entry.clientSeq);
      } catch (err) {
        if (classifyReplayError(trpcErrorCode(err), entry.procedure, entry.retries) === 'drop') {
          await deps.remove(entry.clientSeq);
          deps.report({ reason: 'rejected', entry, message: refusalMessage(err) });
          await holdFollowers(entry, index + 1);
        } else {
          entry.lastAttemptAt = deps.now();
          await deps.save(entry);
          stayBehind(target);
        }
      }
      continue;
    }

    // An earlier write to the same thing is held: this one waits for it.
    if (waitsBehind(target, behind)) {
      stayBehind(target);
      continue;
    }
    // Still backing off from its last failure: stop here rather than skip
    // ahead, so later writes can't overtake it.
    if (!isRetryDue(entry.retries + (entry.waits ?? 0), entry.lastAttemptAt, deps.now())) break;
    try {
      await send(entry);
      await deps.remove(entry.clientSeq);
    } catch (err) {
      if (classifyReplayError(trpcErrorCode(err), entry.procedure, entry.retries) === 'drop') {
        // Server-side rejection — keeping it in the queue won't help.
        await deps.remove(entry.clientSeq);
        deps.report({ reason: 'rejected', entry, message: refusalMessage(err) });
        await holdFollowers(entry, index + 1);
        continue;
      }
      if (!replayCountsTowardGiveUp(err)) {
        // No answer, a lapsed session or a server that says "later": the
        // entry is not at fault. Stop, preserving order for next time. A
        // "later" spaces the next try out; no answer does not.
        if (saysLater(err)) {
          entry.waits = (entry.waits ?? 0) + 1;
          entry.lastAttemptAt = deps.now();
          await deps.save(entry);
        }
        break;
      }
      entry.retries += 1;
      entry.lastAttemptAt = deps.now();
      if (shouldGiveUp(entry.retries)) {
        // It failed every try. Keep it, out of the line, and say so; the
        // writes to other things go on (H3: it must not block the queue).
        entry.heldAt = deps.now();
        entry.heldWhy = 'failing';
        await deps.save(entry);
        deps.report({ reason: 'held', entry });
        stayBehind(target);
        continue;
      }
      await deps.save(entry);
      // Stop the loop on first transient — preserves order on next attempt.
      break;
    }
  }
}
