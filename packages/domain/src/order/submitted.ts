/**
 * The order as it was submitted (2026-11-05).
 *
 * A reviewer's edits overwrite the lines in place (ItemAdjusted on the
 * contributor's row), so after review the read model only holds the
 * approved version. The owner needs both: what the store asked for and
 * what was approved. The event log still has every step, so the submitted
 * version is the state folded up to the LAST `Submitted` event (a
 * rejected order sent again is reviewed as its new submission).
 *
 * The sender may go on changing a sent order until a reviewer picks it up
 * (assertCanEditSession). Those changes are part of what the store asked
 * for, so the submitted version follows them: it is the state after the
 * sender's last change that came before any reviewer picked the order up
 * or changed it. Read as a review edit, a line the sender added after
 * sending showed on the receipt as "changed in review".
 */
import { milliQty, qtyTotalsBySku } from '@compass/contracts/quantity';
import { apply, emptyState, type OrderState } from './state';
import type { OrderEvent, SessionExtraItem } from './events';

export interface SubmittedSnapshot {
  /** seq of the event the snapshot was taken at: the Submitted event, or
   *  the sender's last change after it and before review. */
  seq: number;
  /** skuId → total qty across contributors ("2.5"), lines above 0 only. */
  totals: Map<string, string>;
  extras: SessionExtraItem[];
}

/** Null when the stream was never submitted or cannot be folded (a gap). */
export function submittedSnapshot(
  streamId: string,
  events: readonly OrderEvent[],
): SubmittedSnapshot | null {
  let state: OrderState = emptyState(streamId);
  let snap: SubmittedSnapshot | null = null;
  // Since the last submission: a reviewer picked the order up or changed it.
  let reviewed = false;
  try {
    for (const e of events) {
      state = apply(state, e);
      if (e.type === 'Submitted') {
        snap = snapshotOf(state);
        reviewed = false;
        continue;
      }
      if (!snap || state.status !== 'submitted') continue;
      if (e.type === 'Claimed') {
        reviewed = true;
      } else if (e.type === 'ItemAdjusted' || e.type === 'SessionExtrasSet') {
        if (!reviewed && e.payload.byMemberId === state.initiatedByMemberId) {
          snap = snapshotOf(state);
        } else {
          reviewed = true;
        }
      }
    }
  } catch {
    return null;
  }
  return snap;
}

function snapshotOf(state: OrderState): SubmittedSnapshot {
  // Review QTY-01 (2026-11-11): exact, not float sums.
  const totals = new Map<string, string>();
  for (const [skuId, milli] of qtyTotalsBySku(state.items.values())) {
    totals.set(skuId, milliQty(milli));
  }
  return { seq: state.seq, totals, extras: state.extras.map((e) => ({ ...e })) };
}
