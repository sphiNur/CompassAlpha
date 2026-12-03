/**
 * What the order page asks of a batch's status (review ORD-10, step 2:
 * they lived in OrderPage, read by its hooks and views alike).
 */

/** Statuses where the batch is sent and no longer editable by its owner. */
export function isLockedStatus(status: string | null | undefined): boolean {
  return (
    status === 'submitted' || status === 'approved' || status === 'in_run' || status === 'archived'
  );
}

/**
 * ORD-4 (2026-10-30): a batch of the day a reviewer sent back, other than
 * the one on screen. Every view of the page says so, with a way to it.
 */
export function otherRejectedBatch<B extends { id: string; status: string }>(
  batches: readonly B[] | undefined,
  shownId: string | undefined,
): B | null {
  return (batches ?? []).find((b) => b.status === 'rejected' && b.id !== shownId) ?? null;
}

/**
 * Whether the person who sent `batch` can still change it without
 * withdrawing it: it is theirs, it waits for review, and no one else has
 * started reviewing it. The domain's own rule (assertCanEditSession): until
 * a reviewer picks the order up, its owner may go on changing it.
 *
 * People withdrew a sent order, changed a line or two and sent it again;
 * the order left the review queue meanwhile and the reviewers were told
 * of a "new" order a second time.
 */
export function canEditSent(
  batch:
    | {
        id: string;
        status: string;
        initiatedByMemberId?: string | null;
        claimedByMemberId?: string | null;
      }
    | null
    | undefined,
  myMemberId: string | null | undefined,
): boolean {
  if (!batch || !myMemberId) return false;
  if (batch.id === 'optimistic' || batch.status !== 'submitted') return false;
  if (batch.initiatedByMemberId !== myMemberId) return false;
  return !batch.claimedByMemberId || batch.claimedByMemberId === myMemberId;
}

/**
 * Changing sent order `sentId` in place ended without the person ending
 * it. True when a reviewer is the reason: the same order, now picked up by
 * someone else or already decided. Any other end (the page's order is a
 * different one now, or this one is a draft again) is not a reviewer's
 * doing, and the page must not say it was.
 */
export function editSentEndedByReview(
  current: { id: string; status: string; claimedByMemberId?: string | null } | null | undefined,
  sentId: string,
  myMemberId: string | null | undefined,
): boolean {
  if (!current || current.id !== sentId) return false;
  if (current.status === 'submitted') {
    return !!current.claimedByMemberId && current.claimedByMemberId !== myMemberId;
  }
  return current.status !== 'draft';
}
