/**
 * Order router — the canonical event-sourced flow.
 *
 * Reads:   query the read_model.order_sessions_v + order_items_v
 * Writes:  load events → decide() → append events → project → return new state
 *
 * decide() is pure (`@compass/domain`); this file is the *only* place where
 * that pure logic touches the DB and the network.
 */
import { TRPCError } from '@trpc/server';
import { logger } from '../../infra/log';
import { and, asc, desc, eq, exists, gt, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { schema as s, type DB } from '@compass/db';
import {
  AdjustItemInputSchema,
  ExtrasSuggestionsInputSchema,
  LastSubmittedInputSchema,
  MarkExtraStatusInputSchema,
  PendingListInputSchema,
  RejectInputSchema,
  SessionDetailInputSchema,
  SetNoteInputSchema,
  SetSessionExtrasInputSchema,
  SetSessionNoteInputSchema,
  SimpleSessionCommandSchema,
  TakeOverClaimInputSchema,
  TodayBatchesInputSchema,
  TodaySessionInputSchema,
  UnapproveInputSchema,
  UuidSchema,
  milliQty,
  qtyMilli,
  qtyTotalsBySku,
} from '@compass/contracts';
import {
  apply,
  changedByOthersSince,
  decide,
  emptyState,
  frozenDateProblem,
  replay,
  type ActorCtx,
  type OrderCommand,
  type OrderEvent,
  type OrderState,
  type SkuCtx,
  submittedSnapshot,
} from '@compass/domain/order';
import { DomainError } from '@compass/domain';
import { priceStoreIds, pricesVisibleFor, redactMoneyFor } from '../../services/priceRedaction';
import { authedProcedure, idempotentMutation, rethrowDomainError, router } from '../trpc';
import type { RequestContext } from '../context';
import { ConcurrentDraftError, readOrderEvents, writeOrderEvents } from '@compass/streams';
import {
  isStreamSeqConflict,
  isUniqueViolation,
  pgConstraintName,
  withStreamConflictRetry,
} from '../../services/pgErrors';
import { dispatchOrderEventNotifications } from '../../services/notifyForEvent';
import { memberProfiles } from '../../services/memberProfiles';
import {
  estimateLines,
  loadSkuLastPrices,
  loadSkuUsualPayment,
  type SkuUsualPayment,
} from '../../services/priceStats';
import {
  assertActorAssignedToStore,
  effectivePermissionsForStore,
  getActorStoreIdsForPermission,
} from '../../services/storeScope';
import { hub } from '../../realtime/hub';
import { loadStoreToday, orgToday, storeToday } from '../../services/timeZone';

function buildActor(
  ctx: {
    session: NonNullable<{ permissions: ReadonlySet<string>; userId: string; memberId: string }>;
  },
  state: OrderState,
  /** When provided, overrides ctx.session.permissions — used by
   *  `runSimpleCommand` to inject the per-store effective permissions
   *  (with allow/deny overrides applied) so the domain command's
   *  `actor.permissions.has(...)` checks reflect store-scoped grants
   *  (added 2026-05-06). */
  effectivePermissions?: ReadonlySet<string>,
): ActorCtx {
  return {
    userId: ctx.session.userId,
    memberId: ctx.session.memberId,
    permissions: effectivePermissions ?? ctx.session.permissions,
    isClaimer: state.claimedByMemberId === ctx.session.memberId,
  };
}

async function loadSku(db: DB, orgId: string, skuId: string): Promise<SkuCtx> {
  const row = await db.query.skus.findFirst({
    where: (k, { eq: eq2, and: and2 }) => and2(eq2(k.id, skuId), eq2(k.orgId, orgId)),
  });
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'order.errors.skuMissing' });
  return { id: row.id, step: row.step, unit: row.unit, isArchived: row.isArchived };
}

/**
 * The session a member's OWN edit at (store, date) lands on: the open
 * draft, else the most recent REJECTED batch (domain lets the owner fix
 * it in place and re-Submit) — the same priority todaySession uses, so
 * the row the page shows is the row we write. `undefined` = neither
 * exists and the caller may lazy-create a draft.
 *
 * Hoisted 2026-10-21 (CA-27) from adjustItem's self-edit branch so
 * setSessionExtras' store form resolves the exact same row.
 */
async function findSelfEditSession(
  tx: DB,
  orgId: string,
  storeId: string,
  memberId: string,
  date: string,
) {
  return (
    (await tx.query.orderSessionsV.findFirst({
      where: (sess, { eq: eq2, and: and2 }) =>
        and2(
          eq2(sess.orgId, orgId),
          eq2(sess.storeId, storeId),
          eq2(sess.orderDate, date),
          eq2(sess.initiatedByMemberId, memberId),
          eq2(sess.status, 'draft'),
        ),
    })) ??
    (await tx.query.orderSessionsV.findFirst({
      where: (sess, { eq: eq2, and: and2 }) =>
        and2(
          eq2(sess.orgId, orgId),
          eq2(sess.storeId, storeId),
          eq2(sess.orderDate, date),
          eq2(sess.initiatedByMemberId, memberId),
          eq2(sess.status, 'rejected'),
        ),
      orderBy: (sess, { desc }) => [desc(sess.decidedAt), desc(sess.updatedAt)],
    }))
  );
}

/**
 * 2026-10-21 audit CA-25: a self-edit that would LAZY-CREATE a draft for
 * a business day that is already over. Only the offline outbox sends a
 * past `date` (frozen at enqueue time); replaying it the next morning
 * used to start a phantom draft on yesterday's date — or, before the
 * date was frozen, silently put yesterday's quantities into today's
 * order. Refuse it; the client drops the entry with a visible toast.
 * Editing an EXISTING draft/rejected session of that day still works.
 */
function assertNotStaleOfflineCreate(requestedDate: string | undefined, today: string): void {
  // `today` is the store's business date (P2-07, 2026-12): the device
  // freezes the same date, from the same function, so a write made after
  // midnight in a store whose day has not ended is neither stale nor ahead.
  const problem = frozenDateProblem(requestedDate, today);
  if (problem === 'past') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'order.errors.staleOfflineEdit',
    });
  }
  // ORD-11 (2026-10-30, owner decision): the date is frozen on the device,
  // so a phone whose clock runs ahead opened a draft for a day that has
  // not come, invisible today and puzzling tomorrow.
  if (problem === 'ahead') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'order.errors.deviceDateAhead',
    });
  }
}

/**
 * 2026-10-21 audit CA-43 "approve what you saw": refuse a decision when
 * someone other than the caller changed the order after the `lastSeq`
 * the client was looking at. Requests without `expectedSeq` (older
 * clients) are not checked.
 */
function assertSeenLatest(
  events: OrderEvent[],
  expectedSeq: number | undefined,
  userId: string,
): void {
  if (expectedSeq === undefined) return;
  // R2-APR-3 (2026-10-31): a seq the order never reached (ahead of the
  // stream, or negative) is not a version anyone saw; it used to pass.
  const currentSeq = events.reduce((max, e) => Math.max(max, e.seq), 0);
  if (expectedSeq < 0 || expectedSeq > currentSeq) {
    throw new TRPCError({ code: 'CONFLICT', message: 'order.errors.staleSeq' });
  }
  if (changedByOthersSince(events, expectedSeq, userId)) {
    throw new TRPCError({ code: 'CONFLICT', message: 'order.errors.staleSeq' });
  }
}

/** Stores where the actor may approve or claim orders (null = all). */
async function approverStoreIds(
  tx: DB,
  session: { memberId: string; permissions: ReadonlySet<string> },
): Promise<string[] | null> {
  const [approve, claim] = await Promise.all([
    getActorStoreIdsForPermission(tx, session.memberId, 'order.approve', session.permissions),
    getActorStoreIdsForPermission(tx, session.memberId, 'order.claim', session.permissions),
  ]);
  if (approve === null || claim === null) return null;
  return [...new Set([...approve, ...claim])];
}

/**
 * APR-4: an order is read by the one who placed it, or by someone who
 * approves or claims orders at its store. Review ORD-05 (2026-11-09):
 * submittedVersion checked only the store assignment, so any member of
 * the store could read another member's order as submitted, which
 * sessionDetail refused. Both use this now.
 */
async function assertCanReadSession(
  tx: DB,
  session: { memberId: string; permissions: ReadonlySet<string> },
  order: { storeId: string; initiatedByMemberId: string | null },
): Promise<void> {
  await assertActorAssignedToStore(tx, session.memberId, order.storeId, session.permissions);
  if (order.initiatedByMemberId === session.memberId) return;
  const effective = await effectivePermissionsForStore(
    tx,
    session.memberId,
    order.storeId,
    session.permissions,
  );
  if (!effective.has('order.approve') && !effective.has('order.claim')) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'order.errors.cannotApprove' });
  }
}

/**
 * One order write, decided again when it lost a race (ORD-6, 2026-10-30):
 * the stream sequence, or two devices of the same person lazily creating
 * today's draft at once (osv_org_store_member_date_draft_unique, which
 * used to surface from the projection as a 500 and lose the tap). The
 * retry finds the draft the other device made and applies the change
 * there; quantities are absolute, so deciding again is safe. A race lost
 * every time is CONFLICT, which the page reconciles by refetching.
 */
async function withOrderWriteRetry<T>(ctx: RequestContext, fn: (tx: DB) => Promise<T>): Promise<T> {
  try {
    return await withStreamConflictRetry(
      () => ctx.withOrg(fn),
      3,
      (err) =>
        err instanceof ConcurrentDraftError ||
        isStreamSeqConflict(err) ||
        (isUniqueViolation(err) &&
          pgConstraintName(err) === 'osv_org_store_member_date_draft_unique'),
    );
  } catch (err) {
    if (err instanceof ConcurrentDraftError || isUniqueViolation(err)) {
      throw new TRPCError({ code: 'CONFLICT', message: 'order.errors.staleSeq' });
    }
    throw err;
  }
}

/*
 * The steps every order write shares (review ORD-06). adjustItem,
 * setNote, setSessionNote, setSessionExtras, markExtraStatus and
 * runSimpleCommand each wrote them out, and the copies had drifted: two
 * did not decide again after losing the race for the stream, one told no
 * open screen, and each read the stream with its own cast.
 */

/**
 * The session a write names, with the caller's permissions at its store
 * and its stream replayed.
 *
 * Multi-store guard: the caller must be assigned to the session's store
 * (or be an admin through the bypass), so "store A's manager approves
 * store B's order" is impossible at the server. The permissions are the
 * store's effective ones (2026-05-06): its allow/deny overrides on top of
 * the session's, which the domain command's `actor.permissions` sees.
 */
async function openSessionForWrite(tx: DB, ctx: RequestContext, sessionId: string) {
  const session = await loadSession(tx, ctx.session!.orgId, sessionId);
  await assertActorAssignedToStore(
    tx,
    ctx.session!.memberId,
    session.storeId,
    ctx.session!.permissions,
  );
  const perms = await effectivePermissionsForStore(
    tx,
    ctx.session!.memberId,
    session.storeId,
    ctx.session!.permissions,
  );
  const events = await readOrderEvents(tx, session.id);
  return { session, perms, events, state: replay(session.id, events) };
}

/**
 * Decide `command` on `state`: its events are added to `out`, and the
 * state after them is returned. A domain refusal is answered with its
 * i18n key.
 */
function decideInto(state: OrderState, out: OrderEvent[], command: OrderCommand): OrderState {
  let events: OrderEvent[];
  try {
    events = decide(state, command);
  } catch (err) {
    rethrowDomainError(err);
  }
  out.push(...events);
  return events.reduce(apply, state);
}

/**
 * Store a write's events in the caller's transaction and tell whoever it
 * concerns: append and project them, send the notifications they call
 * for (in the same transaction, so recipients see them in step with the
 * read model), and tell the org's open screens. `state` is the state
 * after the events.
 */
async function commitOrderWrite(
  tx: DB,
  ctx: RequestContext,
  state: OrderState,
  events: OrderEvent[],
  idempotencyKey?: string,
): Promise<void> {
  const orgId = ctx.session!.orgId;
  await writeOrderEvents(tx, orgId, state.streamId, events, idempotencyKey);
  await dispatchOrderEventNotifications(tx, orgId, ctx.session!.userId, state, events);
  hub.publish(orgId, {
    type: 'order.changed',
    orgId,
    sessionId: state.streamId,
    lastSeq: state.seq,
  });
  // M3.37 (2026-05-19): an order in a run is shown on the run page too
  // (its extras), which listens for run.changed only. The order's seq
  // doubles as a freshness hint; the page just refetches.
  if (state.runId) {
    hub.publish(orgId, { type: 'run.changed', orgId, runId: state.runId, lastSeq: state.seq });
  }
}

export const orderRouter = router({
  /**
   * The caller's own order for (storeId, date): the open draft, else the
   * latest rejected batch, else the latest sent one; or the batch named by
   * `sessionId`. Null when there is none. Review ORD-18 (2026-11): this
   * said the session was shared across the store's staff; it is the
   * caller's own since 0005.
   */
  todaySession: authedProcedure.input(TodaySessionInputSchema).query(async ({ ctx, input }) => {
    return ctx.withOrg(async (tx) => {
      // Verify storeId belongs to my org (cross-tenant guard).
      const store = await tx.query.stores.findFirst({
        where: (st, { eq: eq2, and: and2 }) =>
          and2(eq2(st.id, input.storeId), eq2(st.orgId, ctx.session!.orgId)),
      });
      if (!store) throw new TRPCError({ code: 'FORBIDDEN', message: 'auth.errors.storeForbidden' });
      // Multi-store isolation: even within the same org, a member must
      // be assigned to this store to read its draft.
      await assertActorAssignedToStore(
        tx,
        ctx.session!.memberId,
        input.storeId,
        ctx.session!.permissions,
      );

      const date = input.date ?? (await loadStoreToday(tx, ctx.session!, input.storeId));
      // 0005 (2026-05-04): per-member sessions. Each staff sees ONLY
      // their own draft for this (store, date) — never another staff's.
      // M3.32 (2026-05-18): multi-batch-per-day support (migration 0026)
      // means a (member, store, date) can carry multiple session rows
      // — at most one in 'draft' status, plus N already-submitted /
      // approved / etc. This query returns the OPEN draft if one
      // exists; if the user has already submitted everything for
      // today, returns null and the FE shows an empty-state with a
      // "start a new batch" affordance.
      // ORD-4 (2026-10-30): a batch the caller picked from the day's list.
      // Only their own, at this store; nothing else is returned. Review
      // ORD-26 (2026-11): read once (it was looked up twice).
      let session = await tx.query.orderSessionsV.findFirst({
        where: (sess, { eq: eq2, and: and2 }) =>
          input.sessionId
            ? and2(
                eq2(sess.id, input.sessionId),
                eq2(sess.orgId, ctx.session!.orgId),
                eq2(sess.storeId, input.storeId),
                eq2(sess.initiatedByMemberId, ctx.session!.memberId),
              )
            : and2(
                eq2(sess.orgId, ctx.session!.orgId),
                eq2(sess.storeId, input.storeId),
                eq2(sess.orderDate, date),
                eq2(sess.initiatedByMemberId, ctx.session!.memberId),
                eq2(sess.status, 'draft'),
              ),
      });
      if (input.sessionId && !session) return null;
      // 2026-10-21 audit CA-02: next, the most recent REJECTED batch. The
      // domain keeps it 'rejected' and lets the owner edit + re-Submit (or
      // Withdraw) it; before this it was never returned, so a rejected
      // order simply vanished from the staff's Order page.
      if (!session) {
        session = await tx.query.orderSessionsV.findFirst({
          where: (sess, { eq: eq2, and: and2 }) =>
            and2(
              eq2(sess.orgId, ctx.session!.orgId),
              eq2(sess.storeId, input.storeId),
              eq2(sess.orderDate, date),
              eq2(sess.initiatedByMemberId, ctx.session!.memberId),
              eq2(sess.status, 'rejected'),
            ),
          orderBy: (sess, { desc: desc2 }) => [desc2(sess.decidedAt), desc2(sess.updatedAt)],
        });
      }
      // 2026-10-21 audit CA-01: the receipt fallback used to require
      // `claimed_by IS NULL`, so the moment a manager claimed the batch it
      // disappeared (empty catalog → staff re-ordered). Claimed batches
      // are returned too; the page shows its "under review by X" banner.
      if (!session) {
        session = await tx.query.orderSessionsV.findFirst({
          where: (sess, { eq: eq2, and: and2, inArray: inArray2 }) =>
            and2(
              eq2(sess.orgId, ctx.session!.orgId),
              eq2(sess.storeId, input.storeId),
              eq2(sess.orderDate, date),
              eq2(sess.initiatedByMemberId, ctx.session!.memberId),
              inArray2(sess.status, ['submitted', 'approved', 'in_run']),
            ),
          orderBy: (sess, { desc: desc2 }) => desc2(sess.submittedAt),
        });
      }
      if (!session) return null;
      const items = await tx.query.orderItemsV.findMany({
        where: (it, { eq: eq2 }) => eq2(it.sessionId, session.id),
      });
      // 2026-07-30: resolve the claimer's name. The Order page's
      // "under review by X" banner had `who: 'manager'` hardcoded — an
      // English literal, and the same "nobody can tell WHO is sitting on
      // it" problem M3.22 fixed for the approval queue. sessionDetail and
      // pendingList already ship this; todaySession didn't.
      // DX-ORD-3 (2026-11-01): a rejected batch says who sent it back.
      const deciderId = session.status === 'rejected' ? session.decidedByMemberId : null;
      const names = await memberProfiles(tx, [session.claimedByMemberId, deciderId]);
      // Per-(sku, member) rows. Aggregate by sku for the UI's running
      // total; also expose the raw per-contributor rows so the OrderPage
      // can show "Apple — your 3, total 5" and ApprovalPage can show
      // the breakdown for in-place manager edits. Review QTY-01
      // (2026-11-11): exact, in thousandths, not float sums.
      const totalBySku = qtyTotalsBySku(items);
      return {
        id: session.id,
        storeId: session.storeId,
        initiatedByMemberId: session.initiatedByMemberId,
        submittedByMemberId: session.submittedByMemberId,
        orderDate: session.orderDate,
        status: session.status,
        claimedByMemberId: session.claimedByMemberId,
        claimedByDisplayName: session.claimedByMemberId
          ? (names.get(session.claimedByMemberId)?.displayName ?? null)
          : null,
        claimedAt: session.claimedAt?.toISOString() ?? null,
        submittedAt: session.submittedAt?.toISOString() ?? null,
        decidedAt: session.decidedAt?.toISOString() ?? null,
        decidedByMemberId: session.decidedByMemberId,
        /** Who rejected it (rejected batches only; null otherwise). */
        decidedByDisplayName: deciderId ? (names.get(deciderId)?.displayName ?? null) : null,
        rejectReason: session.rejectReason,
        runId: session.runId,
        lastSeq: session.lastSeq,
        /** Session-level free-text "其他物品" note (M1.8). Deprecated
         *  M3.16-C; superseded by `extras`. Still surfaced for any
         *  pre-M3.16 sessions whose notes haven't been migrated. */
        notes: session.notes,
        /**
         * Structured "其他物品" line items (M3.16-C, 2026-05-16).
         * Array of { name, qty, unit, note? }. Empty when nothing
         * has been added.
         */
        extras: (session.extrasJson ?? []) as Array<{
          name: string;
          qty: string;
          unit: string;
          note?: string;
        }>,
        /** Aggregate qty per SKU (sum across contributors). */
        totals: [...totalBySku.entries()].map(([skuId, milli]) => ({
          skuId,
          qty: milliQty(milli),
        })),
        /** Raw per-(sku, contributor) rows. */
        items: items.map((i) => ({
          skuId: i.skuId,
          contributorMemberId: i.contributorMemberId,
          qty: i.qty,
          note: i.note,
          updatedByMemberId: i.updatedByMemberId,
          updatedAt: i.updatedAt?.toISOString() ?? null,
        })),
      };
    });
  }),

  /**
   * Every session this member started for one (store, date) (2026-07-30).
   *
   * `todaySession` deliberately returns ONE session — the open draft, else
   * the most recent rejected one, else the most recent submitted one. That's the right answer for
   * "what am I editing", and it was also the only thing the Order page
   * knew, which made M3.32's multi-batch-per-day support invisible: submit
   * a batch, start another, and the first one silently vanished from your
   * view. There was no list, no count, and no way back to what you'd sent.
   *
   * This is the list. Cheap enough to run alongside todaySession on every
   * Order-page mount: one indexed read plus a single price-history scan
   * shared across the batches.
   */
  todayBatches: authedProcedure
    .input(TodayBatchesInputSchema)
    .query(async ({ ctx, input }) => {
      return ctx.withOrg(async (tx) => {
        const store = await tx.query.stores.findFirst({
          where: (st, { eq: eq2, and: and2 }) =>
            and2(eq2(st.id, input.storeId), eq2(st.orgId, ctx.session!.orgId)),
        });
        if (!store) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'auth.errors.storeForbidden' });
        }
        await assertActorAssignedToStore(
          tx,
          ctx.session!.memberId,
          input.storeId,
          ctx.session!.permissions,
        );

        const date = input.date ?? (await loadStoreToday(tx, ctx.session!, input.storeId));
        const sessions = await tx.query.orderSessionsV.findMany({
          where: (sess, { eq: eq2, and: and2 }) =>
            and2(
              eq2(sess.orgId, ctx.session!.orgId),
              eq2(sess.storeId, input.storeId),
              eq2(sess.orderDate, date),
              eq2(sess.initiatedByMemberId, ctx.session!.memberId),
            ),
          // `submittedAt ASC NULLS LAST`: a batch keeps its number while
          // the user keeps editing. The open draft (null) sorts last and
          // becomes the highest number, which is what "the one I'm working
          // on now" should be. There is no createdAt on this read model,
          // and updatedAt would reshuffle the list on every keystroke.
          // Review ORD-27 (2026-11): numbers are by time sent, as on the
          // run page (sessionSelection batchNumbers), so they change when
          // a batch is sent again: withdrawing clears its submittedAt and
          // re-submitting a rejected or withdrawn batch stamps a new one.
          orderBy: (sess) => sql`${sess.submittedAt} asc nulls last`,
        });
        if (sessions.length === 0) return [];

        const ids = sessions.map((x) => x.id);
        const items = await tx.query.orderItemsV.findMany({
          where: (it, { inArray: inArray2 }) => inArray2(it.sessionId, ids),
        });

        // Per-session distinct-SKU totals, so itemCount matches what the
        // review sheet and the approval card call "N 项".
        // Whole thousandths, not floats (RUNAPI-05).
        const qtyBySession = new Map<string, Map<string, bigint>>();
        for (const it of items) {
          const qty = qtyMilli(it.qty);
          if (qty <= 0n) continue;
          const perSku = qtyBySession.get(it.sessionId) ?? new Map<string, bigint>();
          perSku.set(it.skuId, (perSku.get(it.skuId) ?? 0n) + qty);
          qtyBySession.set(it.sessionId, perSku);
        }

        const allSkuIds = new Set<string>();
        for (const perSku of qtyBySession.values()) {
          for (const skuId of perSku.keys()) allSkuIds.add(skuId);
        }
        // Staff without prices.view get no estimate (HIS-4 / ORD-12) —
        // prices.view in THIS store (D6 / RE-SHL-3, 2026-10-31). Nothing
        // is looked up for them, and each row is redacted (ORD-33).
        const priceStores = await priceStoreIds(tx, ctx.session!);
        const priceStats =
          allSkuIds.size > 0 && pricesVisibleFor(priceStores, [input.storeId])
            ? await loadSkuLastPrices(tx, ctx.session!.orgId, [...allSkuIds])
            : new Map();

        // RE-ORD-5 (2026-10-30): an empty draft (everything set back to 0)
        // and one archived as such are not batches; listing them showed
        // 「草稿 0 项」 and shifted the numbers.
        const listed = sessions.filter(
          (sess) =>
            !(
              (sess.status === 'draft' || sess.status === 'archived') &&
              !qtyBySession.has(sess.id) &&
              ((sess.extrasJson as unknown[] | null)?.length ?? 0) === 0
            ),
        );
        return listed.map((sess, idx) => {
          const perSku = qtyBySession.get(sess.id) ?? new Map<string, bigint>();
          const est = estimateLines(
            [...perSku.entries()].map(([skuId, qty]) => ({ skuId, qty: milliQty(qty) })),
            priceStats,
          );
          return redactMoneyFor(priceStores, [input.storeId], {
            id: sess.id,
            status: sess.status,
            /** 1-based position among today's batches — what the UI labels. */
            batchNumber: idx + 1,
            submittedAt: sess.submittedAt?.toISOString() ?? null,
            claimedByMemberId: sess.claimedByMemberId,
            itemCount: perSku.size,
            extrasCount: (sess.extrasJson as unknown[] | null)?.length ?? 0,
            estimatedTotal: est.known > 0 ? est.total : null,
            /** ORD-4: the reason, so a rejected batch can say why. */
            rejectReason: sess.status === 'rejected' ? (sess.rejectReason ?? null) : null,
          });
        });
      });
    }),

  /** One order by id, any status: the approval card's lines. Read by its
   *  owner or by a reviewer at its store (assertCanReadSession). */
  sessionDetail: authedProcedure
    .input(SessionDetailInputSchema)
    .query(async ({ ctx, input }) => {
      return ctx.withOrg(async (tx) => {
        const session = await tx.query.orderSessionsV.findFirst({
          where: (sess, { eq: eq2, and: and2 }) =>
            and2(eq2(sess.id, input.sessionId), eq2(sess.orgId, ctx.session!.orgId)),
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'order.errors.sessionMissing' });
        }
        await assertCanReadSession(tx, ctx.session!, session);
        const items = await tx.query.orderItemsV.findMany({
          where: (it, { eq: eq2 }) => eq2(it.sessionId, session.id),
        });
        // Resolve current + previous claimer display info so the detail
        // view can mirror pendingList's "Under review by X" (and
        // "previously by Y" after a takeover handoff) banners.
        // ORD-09 (2026-11-11): and who added each line. The approval card
        // read names from admin.memberList, which needs users.manage;
        // without it a line showed the first six characters of an id.
        const memberById = await memberProfiles(tx, [
          session.claimedByMemberId,
          session.previousClaimerMemberId,
          ...items.map((i) => i.contributorMemberId),
        ]);
        const claimer = session.claimedByMemberId
          ? (memberById.get(session.claimedByMemberId) ?? null)
          : null;
        const prevClaimer = session.previousClaimerMemberId
          ? (memberById.get(session.previousClaimerMemberId) ?? null)
          : null;
        // Same shape as todaySession: per-(sku, contributor) rows + sku totals.
        const totalBySku = qtyTotalsBySku(items);
        // 2026-10-11: how each product was last paid, so the approver
        // reads a line as "about this much, in cash". Null when it has
        // never been bought: there is nothing to go on.
        const usualPayment = await loadSkuUsualPayment(tx, ctx.session!.orgId, [
          ...totalBySku.keys(),
        ]);
        return {
          id: session.id,
          storeId: session.storeId,
          initiatedByMemberId: session.initiatedByMemberId,
          submittedByMemberId: session.submittedByMemberId,
          orderDate: session.orderDate,
          status: session.status,
          claimedByMemberId: session.claimedByMemberId,
          claimedByDisplayName: claimer?.displayName ?? null,
          claimedByAvatarUrl: claimer?.avatarUrl ?? null,
          previousClaimerDisplayName: prevClaimer?.displayName ?? null,
          claimedAt: session.claimedAt?.toISOString() ?? null,
          submittedAt: session.submittedAt?.toISOString() ?? null,
          decidedAt: session.decidedAt?.toISOString() ?? null,
          decidedByMemberId: session.decidedByMemberId,
          rejectReason: session.rejectReason,
          runId: session.runId,
          lastSeq: session.lastSeq,
          /** Session-level free-text note (M1.8, deprecated M3.16-C). */
          notes: session.notes,
          /** Structured "其他物品" line items (M3.16-C). */
          extras: (session.extrasJson ?? []) as Array<{
            name: string;
            qty: string;
            unit: string;
            note?: string;
          }>,
          totals: [...totalBySku.entries()].map(([skuId, milli]) => ({
            skuId,
            qty: milliQty(milli),
            usualPayment:
              usualPayment.byStoreSku.get(`${session.storeId}:${skuId}`) ??
              usualPayment.bySku.get(skuId) ??
              null,
          })),
          items: items.map((i) => ({
            skuId: i.skuId,
            contributorMemberId: i.contributorMemberId,
            contributorName: memberById.get(i.contributorMemberId)?.displayName ?? null,
            qty: i.qty,
            note: i.note,
            updatedByMemberId: i.updatedByMemberId,
            updatedAt: i.updatedAt?.toISOString() ?? null,
          })),
        };
      });
    }),

  /** 2026-11-05: the order as it was submitted (its last `Submitted`),
   *  so a receipt can show what the store asked for next to what review
   *  approved. Reviewer edits overwrite the read model; the event log
   *  keeps the original. Null for a draft. Read by the same people as
   *  sessionDetail (ORD-05). */
  submittedVersion: authedProcedure
    .input(SessionDetailInputSchema)
    .query(async ({ ctx, input }) => {
      return ctx.withOrg(async (tx) => {
        const session = await tx.query.orderSessionsV.findFirst({
          where: (sess, { eq: eq2, and: and2 }) =>
            and2(eq2(sess.id, input.sessionId), eq2(sess.orgId, ctx.session!.orgId)),
        });
        if (!session) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'order.errors.sessionMissing' });
        }
        await assertCanReadSession(tx, ctx.session!, session);
        if (session.status === 'draft') return null;
        const snap = submittedSnapshot(session.id, await readOrderEvents(tx, session.id));
        if (!snap) return null;
        return {
          seq: snap.seq,
          totals: [...snap.totals.entries()].map(([skuId, qty]) => ({ skuId, qty })),
          extras: snap.extras.map((e) => ({ name: e.name, qty: e.qty, unit: e.unit })),
        };
      });
    }),

  /**
   * UX-02 (2026-11-13): the lines of the store's most recent sent order
   * (submitted, approved, in a run or archived after one), for the Order
   * page's "Repeat last order" on an empty draft. Read-only: the page
   * copies them through adjustItem, as + taps, and the user edits before
   * Submit.
   *
   * Scoped as todaySession (the store is in the caller's org and they are
   * assigned to it). Whose orders: the caller's own, or anyone's at the
   * store for those who approve or claim there, the rule sessionDetail
   * reads by (ORD-05), so staff never see another member's order here.
   * Archived products are left out, and an order whose every line is one
   * is passed over. No order: no lines.
   */
  lastSubmitted: authedProcedure.input(LastSubmittedInputSchema).query(async ({ ctx, input }) => {
    return ctx.withOrg(async (tx) => {
      const orgId = ctx.session!.orgId;
      const memberId = ctx.session!.memberId;
      const store = await tx.query.stores.findFirst({
        where: (st, { eq: eq2, and: and2 }) =>
          and2(eq2(st.id, input.storeId), eq2(st.orgId, orgId)),
      });
      if (!store) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'auth.errors.storeForbidden' });
      }
      await assertActorAssignedToStore(tx, memberId, input.storeId, ctx.session!.permissions);
      const effective = await effectivePermissionsForStore(
        tx,
        memberId,
        input.storeId,
        ctx.session!.permissions,
      );
      const anyAuthor = effective.has('order.approve') || effective.has('order.claim');

      // An order line still worth copying: a quantity, on a product
      // that is not archived.
      const copyable = and(
        gt(s.orderItemsV.qty, '0'),
        eq(s.skus.orgId, orgId),
        eq(s.skus.isArchived, false),
      );
      const [last] = await tx
        .select({
          id: s.orderSessionsV.id,
          orderDate: s.orderSessionsV.orderDate,
          submittedAt: s.orderSessionsV.submittedAt,
        })
        .from(s.orderSessionsV)
        .where(
          and(
            eq(s.orderSessionsV.orgId, orgId),
            eq(s.orderSessionsV.storeId, input.storeId),
            anyAuthor ? undefined : eq(s.orderSessionsV.initiatedByMemberId, memberId),
            inArray(s.orderSessionsV.status, ['submitted', 'approved', 'in_run', 'archived']),
            // A withdrawn batch has none, nor does an emptied draft
            // archived as such (RE-ORD-5): neither was sent.
            isNotNull(s.orderSessionsV.submittedAt),
            exists(
              tx
                .select({ one: sql`1` })
                .from(s.orderItemsV)
                .innerJoin(s.skus, eq(s.skus.id, s.orderItemsV.skuId))
                .where(and(eq(s.orderItemsV.sessionId, s.orderSessionsV.id), copyable)),
            ),
          ),
        )
        .orderBy(desc(s.orderSessionsV.submittedAt))
        .limit(1);
      if (!last) return { sessionId: null, orderDate: null, submittedAt: null, lines: [] };

      const rows = await tx
        .select({ skuId: s.orderItemsV.skuId, qty: s.orderItemsV.qty, unit: s.skus.unit })
        .from(s.orderItemsV)
        .innerJoin(s.skus, eq(s.skus.id, s.orderItemsV.skuId))
        .where(and(eq(s.orderItemsV.sessionId, last.id), copyable))
        // The catalog's order (DX-ORD-6).
        .orderBy(asc(s.skus.sortIndex), asc(s.skus.code));
      // Summed per product (orders from before 0005 may hold several
      // contributors' rows), exactly, in thousandths (QTY-01).
      const unitBySku = new Map(rows.map((row) => [row.skuId, row.unit]));
      return {
        sessionId: last.id,
        orderDate: last.orderDate,
        submittedAt: last.submittedAt?.toISOString() ?? null,
        lines: [...qtyTotalsBySku(rows).entries()].map(([skuId, milli]) => ({
          skuId,
          qty: milliQty(milli),
          unit: unitBySku.get(skuId)!,
        })),
      };
    });
  }),

  /** All sessions in an approver's queue.
   *
   *  Enriched: each row carries `storeName`, `memberName`, `itemCount`,
   *  `totalQty` so the FE doesn't need 3+ extra round-trips per card. */
  pendingList: authedProcedure.input(PendingListInputSchema).query(async ({ ctx, input }) => {
    return ctx.withOrg(async (tx) => {
      // Scope: the stores where this person approves or claims orders
      // (null = all). APR-4 (2026-10-30): it used every assigned store,
      // so staff and buyers could read the whole queue (submitters,
      // estimates, cash/transfer split), and a store where someone is
      // only staff showed Approve buttons that then refused.
      const allowedStoreIds = await approverStoreIds(tx, ctx.session!);
      if (allowedStoreIds !== null && allowedStoreIds.length === 0) {
        // Approves nowhere → nothing to show.
        return [];
      }
      // Asked for a store outside their scope: an empty queue rather than
      // a 403, as queue screens filter by store. Review ORD-30 (2026-11):
      // the query used to run with a made-up store id to get it.
      if (allowedStoreIds !== null && input.storeId && !allowedStoreIds.includes(input.storeId)) {
        return [];
      }
      const storeFilterClause = input.storeId
        ? eq(s.orderSessionsV.storeId, input.storeId)
        : allowedStoreIds === null
          ? undefined
          : inArray(s.orderSessionsV.storeId, allowedStoreIds);

      const sessions = await tx
        .select()
        .from(s.orderSessionsV)
        .where(
          and(
            eq(s.orderSessionsV.orgId, ctx.session!.orgId),
            input.status
              ? eq(s.orderSessionsV.status, input.status)
              : eq(s.orderSessionsV.status, 'submitted'),
            storeFilterClause,
            input.date ? eq(s.orderSessionsV.orderDate, input.date) : undefined,
          ),
        )
        .orderBy(desc(s.orderSessionsV.submittedAt))
        .limit(100);
      if (sessions.length === 0) return [];

      const sessionIds = sessions.map((x) => x.id);
      const storeIds = [...new Set(sessions.map((x) => x.storeId))];
      // Display attribution: prefer the submitter (the person who actually
      // finalized the order), fall back to the initiator (first to add a
      // line) if not yet submitted. Also include any current claimer so
      // the FE can render "Under review by <name>" instead of a UUID or
      // the literal string "reviewer" (bug fixed 2026-05-18). M3.22
      // adds previousClaimer too — so the banner can render
      // "X → Y" after an override or timeout handoff.
      const memberIds = sessions.flatMap((x) => [
        x.submittedByMemberId ?? x.initiatedByMemberId,
        x.claimedByMemberId,
        x.previousClaimerMemberId,
      ]);
      // Item-level distinct contributors per session (for "edited by N people" stat).
      const [items, stores, memberById] = await Promise.all([
        tx.query.orderItemsV.findMany({
          where: (it, { inArray }) => inArray(it.sessionId, sessionIds),
        }),
        tx.query.stores.findMany({
          where: (st, { inArray }) => inArray(st.id, storeIds),
        }),
        memberProfiles(tx, memberIds),
      ]);

      const storeById = new Map(stores.map((x) => [x.id, x]));

      // Per (session, sku) aggregate first, then per-session summary.
      // Whole thousandths, not floats (RUNAPI-05).
      const skuTotalsBySession = new Map<string, Map<string, bigint>>();
      const contributorsBySession = new Map<string, Set<string>>();
      for (const it of items) {
        const qty = qtyMilli(it.qty);
        const skuTotals = skuTotalsBySession.get(it.sessionId) ?? new Map<string, bigint>();
        if (qty > 0n) {
          skuTotals.set(it.skuId, (skuTotals.get(it.skuId) ?? 0n) + qty);
        }
        skuTotalsBySession.set(it.sessionId, skuTotals);
        const cs = contributorsBySession.get(it.sessionId) ?? new Set<string>();
        if (it.contributorMemberId && qty > 0n) cs.add(it.contributorMemberId);
        contributorsBySession.set(it.sessionId, cs);
      }
      const aggregateBySession = new Map<
        string,
        { itemCount: number; totalQty: bigint; contributors: Set<string> }
      >();
      for (const [sessionId, skuTotals] of skuTotalsBySession) {
        let count = 0;
        let total = 0n;
        for (const v of skuTotals.values()) {
          if (v > 0n) {
            count += 1;
            total += v;
          }
        }
        aggregateBySession.set(sessionId, {
          itemCount: count,
          totalQty: total,
          contributors: contributorsBySession.get(sessionId) ?? new Set<string>(),
        });
      }

      // 2026-07-30 (flow review): approval cards carried store, submitter
      // and date but NOT what was in the order. M1.11 had removed the
      // "{itemCount} · {totalQty}" badge on the grounds that "the View
      // items expansion + the inline estimate row already surface count +
      // total" — but triage happens BEFORE expanding, so the approver had
      // to open every card just to learn whether it held 1 line or 80.
      //
      // We ship the count (already aggregated above) plus an estimated
      // value. ORD-01 (2026-11-09): priced by estimateOrder
      // (@compass/contracts), the rule the detail view and the order
      // review sheet run too, so the card and the detail agree to the
      // cent. One extra price-history scan for the whole page, not one per
      // card.
      // D12 (2026-10-31): the card's amount only for those with
      // prices.view, like the batches list (HIS-4 / ORD-12).
      // D6 (2026-10-31): prices.view as effective per store; a card from
      // a store where it does not hold shows no amount (counts stay).
      // Reviews ORD-26 / ORD-33 (2026-11): such a card's estimate is not
      // worked out at all, so no amount of it can be sent by mistake, and
      // nothing is looked up for it.
      const priceStores = await priceStoreIds(tx, ctx.session!);
      const pricedSessions = sessions.filter((sess) =>
        pricesVisibleFor(priceStores, [sess.storeId]),
      );
      const pricedSkuIds = new Set<string>();
      for (const sess of pricedSessions) {
        for (const [skuId, qty] of skuTotalsBySession.get(sess.id) ?? []) {
          if (qty > 0n) pricedSkuIds.add(skuId);
        }
      }
      // 2026-10-11: and how much of it is likely cash and how much
      // transfer, by how each product was last paid. One more scan for
      // the whole page.
      const noUsualPayment: SkuUsualPayment = { byStoreSku: new Map(), bySku: new Map() };
      const [priceStats, usualPayment] =
        pricedSkuIds.size > 0
          ? await Promise.all([
              loadSkuLastPrices(tx, ctx.session!.orgId, [...pricedSkuIds]),
              loadSkuUsualPayment(tx, ctx.session!.orgId, [...pricedSkuIds]),
            ])
          : [new Map(), noUsualPayment];
      const estimateBySession = new Map<string, ReturnType<typeof estimateLines>>();
      for (const sess of pricedSessions) {
        const skuTotals = skuTotalsBySession.get(sess.id);
        if (!skuTotals) continue;
        estimateBySession.set(
          sess.id,
          estimateLines(
            [...skuTotals.entries()].map(([skuId, qty]) => ({ skuId, qty: milliQty(qty) })),
            priceStats,
            { usual: usualPayment, storeId: sess.storeId },
          ),
        );
      }

      return sessions.map((sess) => {
        const agg = aggregateBySession.get(sess.id) ?? {
          itemCount: 0,
          totalQty: 0n,
          contributors: new Set<string>(),
        };
        // Absent for an order of a store the reader may not price, whose
        // row is redacted below too (ORD-33).
        const est = estimateBySession.get(sess.id);
        const priced = est !== undefined && est.known > 0;
        const store = storeById.get(sess.storeId);
        const attribMemberId = sess.submittedByMemberId ?? sess.initiatedByMemberId;
        const member = attribMemberId ? memberById.get(attribMemberId) : null;
        const claimer = sess.claimedByMemberId
          ? memberById.get(sess.claimedByMemberId)
          : null;
        const prevClaimer = sess.previousClaimerMemberId
          ? memberById.get(sess.previousClaimerMemberId)
          : null;
        return redactMoneyFor(priceStores, [sess.storeId], {
          ...sess,
          claimedAt: sess.claimedAt?.toISOString() ?? null,
          submittedAt: sess.submittedAt?.toISOString() ?? null,
          decidedAt: sess.decidedAt?.toISOString() ?? null,
          updatedAt: sess.updatedAt?.toISOString() ?? null,
          storeName: store?.name ?? null,
          storeCode: store?.code ?? null,
          /** "Submitted by" name (or initiator if not yet submitted). */
          attribDisplayName: member?.displayName ?? null,
          attribAvatarUrl: member?.avatarUrl ?? null,
          /** Current claimer display info (null when not claimed; may also
           *  be null if the claimer's member row was archived). */
          claimedByDisplayName: claimer?.displayName ?? null,
          claimedByAvatarUrl: claimer?.avatarUrl ?? null,
          /** Last force-released claimer (M3.22). Set after override or
           *  timeout release; cleared on clean self-release / terminal
           *  state change. */
          previousClaimerDisplayName: prevClaimer?.displayName ?? null,
          itemCount: agg.itemCount,
          totalQty: milliQty(agg.totalQty),
          contributorCount: agg.contributors.size,
          /**
           * Estimated order value (2026-07-30): estimateOrder at the last
           * price paid (ORD-01), the rule the web runs on
           * `catalog.skuPriceStats`. `estimatedKnown` / `estimatedUnknown`
           * count the lines that could and could not be priced, so the FE
           * can say "~450K" honestly instead of passing off a partial sum
           * as the whole order. Null total when nothing could be priced at
           * all.
           */
          estimatedTotal: priced ? est.total : null,
          estimatedKnown: est?.known ?? 0,
          estimatedUnknown: est?.unknown ?? 0,
          /** The same total, split by how each product was last paid. */
          estimatedCash: priced ? est.cash : null,
          estimatedTransfer: priced ? est.transfer : null,
        });
      });
    });
  }),

  /** Adjust an item qty. Lazy-creates a draft if none exists for today. */
  adjustItem: authedProcedure.input(AdjustItemInputSchema).mutation(async ({ ctx, input }) => {
    return withOrderWriteRetry(ctx, async (tx) => {
      // Verify store ownership.
      const store = await tx.query.stores.findFirst({
        where: (st, { eq: eq2, and: and2 }) =>
          and2(eq2(st.id, input.storeId), eq2(st.orgId, ctx.session!.orgId)),
      });
      if (!store) throw new TRPCError({ code: 'FORBIDDEN', message: 'auth.errors.storeForbidden' });
      // P2-07: the store's business date, not the organisation's calendar day.
      const today = storeToday(store, ctx.session!.orgTimezone);
      const date = input.date ?? today;
      // SECURITY (2026-05-04): refuse mutations against soft-deleted
      // stores. Previously the row still existed so this query
      // succeeded, then the SKU/qty write went through silently into
      // an "archived" store's session. Now both staff and admins are
      // blocked. (Admins editing the store's history still works via
      // admin endpoints — this only locks order-write.)
      if (!store.isActive) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'auth.errors.storeArchived',
        });
      }
      await assertActorAssignedToStore(
        tx,
        ctx.session!.memberId,
        input.storeId,
        ctx.session!.permissions,
      );
      const effectivePerms = await effectivePermissionsForStore(
        tx,
        ctx.session!.memberId,
        input.storeId,
        ctx.session!.permissions,
      );

      const sku = await loadSku(tx, ctx.session!.orgId, input.skuId);

      // 0005 (2026-05-04): per-member session lookup.
      //   - Self-edit:     session keyed by (org, store, ME, date).
      //                    Lazy-created if missing.
      //   - Manager-edit:  when `targetMemberId` is supplied, look up
      //                    the TARGET staff's session and edit that.
      //                    Manager doesn't get their own session
      //                    auto-created in this path. Domain
      //                    `assertCanEditSession` then verifies the
      //                    actor is the claimer of that session.
      const ownerForLookup = input.targetMemberId ?? ctx.session!.memberId;
      // M3.34-fix (2026-05-19): the M3.32 status='draft' filter broke
      // the manager-in-place-edit flow (M1.x). When an approver claims
      // a SUBMITTED session and adjusts a row, this lookup returns
      // null (session is 'submitted' not 'draft') → sessionMissing
      // toast.
      //
      // Split by intent:
      //   - Self-edit (no targetMemberId, or === me): find MY draft.
      //     Multi-batch (M3.32) means there can be a submitted row
      //     coexisting with a fresh draft; the status filter still
      //     applies so we lazy-create a new draft instead of resuming
      //     an old submitted one.
      //   - Manager-edit (targetMemberId !== me): edit the target's
      //     SUBMITTED session in place. domain.assertCanEditSession
      //     re-checks claimer / status, so we don't filter by status
      //     here — we just need to find the right (member, store, date)
      //     row. If the staff has multiple sessions, pick the most
      //     recent submitted (or draft) since that's what the manager
      //     just claimed.
      //
      // 2026-07-30 (flow review) — the discriminator was wrong.
      //
      // It read `targetMemberId !== undefined && targetMemberId !== me`.
      // But `targetMemberId` is ONLY ever sent by the approval surface;
      // the order surface omits it entirely. So the extra `!== me` clause
      // did nothing except misroute the one case where approver ==
      // submitter — a completely normal setup (super_admin, or an owner /
      // single-store manager who drafts their own store's order and then
      // approves it).
      //
      // In that case `isManagerEdit` came out false, the lookup asked for
      // "my DRAFT for today", missed the submitted session the approver
      // had just claimed, fell through to the lazy-create branch below
      // (whose guard has the same redundant `!== me` clause, so it didn't
      // stop it either) and SILENTLY CREATED A SECOND DRAFT, writing the
      // approver's edit there. HTTP 200, `applied: []`-shaped response, no
      // toast, the number on screen unchanged — and a phantom order that
      // then shadowed the real one on the staff's Order page.
      //
      // Reproduced on 2026-07-30: submitted 洋葱 0.5 → claimed → tapped +
      // → DB held `submitted 0.500` untouched plus a new `draft 1.500`.
      //
      // Presence of `targetMemberId` IS the intent signal. The domain's
      // assertCanEditSession still re-checks status + claimer, so this
      // only decides WHICH session row we load.
      const isManagerEdit = input.targetMemberId !== undefined;
      // APR-1 (2026-10-30): the approval screen now names the batch it is
      // showing. The (store, date, submitter, claimer) guess below picked
      // the most recently updated batch, so with two batches from the
      // same person on one day a "+" on the first edited the second.
      // Load exactly that session and check it belongs to this store and
      // submitter; the guess stays only for older clients.
      const namedSession =
        isManagerEdit && input.sessionId
          ? await tx.query.orderSessionsV.findFirst({
              where: (sess, { eq: eq2, and: and2 }) =>
                and2(
                  eq2(sess.id, input.sessionId!),
                  eq2(sess.orgId, ctx.session!.orgId),
                  eq2(sess.storeId, input.storeId),
                  eq2(sess.initiatedByMemberId, ownerForLookup),
                ),
            })
          : undefined;
      if (isManagerEdit && input.sessionId && !namedSession) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'order.errors.sessionMissing' });
      }
      const session = namedSession
        ? namedSession
        : isManagerEdit
        ? // Prefer the session this actor has actually claimed. Without
          // this, `orderBy updatedAt` could hand back the approver's own
          // unrelated draft for the same (store, date) when approver ==
          // submitter — the multi-batch case from M3.32.
          (await tx.query.orderSessionsV.findFirst({
            where: (sess, { eq: eq2, and: and2 }) =>
              and2(
                eq2(sess.orgId, ctx.session!.orgId),
                eq2(sess.storeId, input.storeId),
                eq2(sess.orderDate, date),
                eq2(sess.initiatedByMemberId, ownerForLookup),
                eq2(sess.status, 'submitted'),
                eq2(sess.claimedByMemberId, ctx.session!.memberId),
              ),
            orderBy: (sess, { desc }) => desc(sess.updatedAt),
          })) ??
          (await tx.query.orderSessionsV.findFirst({
            where: (sess, { eq: eq2, and: and2, inArray: inArray2 }) =>
              and2(
                eq2(sess.orgId, ctx.session!.orgId),
                eq2(sess.storeId, input.storeId),
                eq2(sess.orderDate, date),
                eq2(sess.initiatedByMemberId, ownerForLookup),
                inArray2(sess.status, ['submitted', 'draft']),
              ),
            orderBy: (sess, { desc }) => desc(sess.updatedAt),
          }))
        : // 2026-10-21 audit CA-02: self-edit targets the open draft, else
          // the most recent REJECTED batch; only when neither exists do we
          // lazy-create a new draft below. (Lookup shared with
          // setSessionExtras via findSelfEditSession, CA-27.)
          await findSelfEditSession(
            tx,
            ctx.session!.orgId,
            input.storeId,
            ownerForLookup,
            date,
          );

      let state: OrderState;
      const collected: OrderEvent[] = [];

      if (!session) {
        // 0005: only allow lazy-create when the actor is editing their
        // OWN session. A manager passing targetMemberId for a staff
        // whose session doesn't exist yet must not create a phantom
        // draft on their behalf — the staff has to start their own.
        //
        // 2026-07-30: dropped the `!== me` clause for the same reason as
        // `isManagerEdit` above — it let the approver == submitter case
        // slip through and lazy-create the phantom draft this guard exists
        // to prevent. Any request carrying targetMemberId comes from the
        // approval surface and must edit an EXISTING session or fail loudly.
        if (isManagerEdit) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'order.errors.sessionMissing',
          });
        }
        assertNotStaleOfflineCreate(input.date, today);
        // Implicit StartDraft. Initiator = first member to add a line.
        // ORD-7 (2026-10-30): a store without order.draft made this throw a
        // DomainError outside any translation — a 500 (and the offline
        // queue retried it). It is translated like AdjustItem's below.
        const fresh = emptyState(randomUUID());
        state = decideInto(fresh, collected, {
          type: 'StartDraft',
          orgId: ctx.session!.orgId,
          storeId: input.storeId,
          orderDate: date,
          actor: buildActor(ctx, fresh, effectivePerms),
        });
      } else {
        const events = await readOrderEvents(tx, session.id);
        state = replay(session.id, events);
        // D12 / U2 (2026-10-31): an approver changing a quantity on an
        // unclaimed order claims it in the same write, instead of a
        // separate Claim tap first. The claim is still taken (other
        // approvers see who is reviewing and the submitter can no longer
        // edit), and the edit is refused if anyone else changed the order
        // after the version the approver was looking at (expectedSeq).
        // Two approvers editing at once: the stream's seq lets one write
        // in; the other is decided again and is refused (notEditor).
        const ownerEditingOwn =
          state.initiatedByMemberId === ctx.session!.memberId && effectivePerms.has('order.draft');
        if (
          isManagerEdit &&
          state.status === 'submitted' &&
          !state.claimedByMemberId &&
          !ownerEditingOwn &&
          effectivePerms.has('order.claim')
        ) {
          assertSeenLatest(events, input.expectedSeq, ctx.session!.userId);
          state = decideInto(state, collected, {
            type: 'Claim',
            actor: buildActor(ctx, state, effectivePerms),
          });
        }
      }

      state = decideInto(state, collected, {
        type: 'AdjustItem',
        skuId: input.skuId,
        qty: input.qty,
        sku,
        actor: buildActor(ctx, state, effectivePerms),
        targetMemberId: input.targetMemberId,
        // ORD-04 (2026-11-09): correlation_id is a uuid column. The key
        // may be any 8-128 characters, and a key that is not a uuid
        // failed the insert with a 500. It is still stored as the
        // event's idempotency_key below.
        correlationId: UuidSchema.safeParse(input.idempotencyKey).success
          ? input.idempotencyKey
          : undefined,
      });
      // No-op: existing qty equals incoming qty and no implicit start needed.
      if (collected.length === 0) {
        return { sessionId: state.streamId, lastSeq: state.seq, applied: [] };
      }

      try {
        // M3.33 (2026-05-18, Wave1 #9): adjustItem used to be the only
        // order write that told no open screen, so two staff pressing
        // +/- on one store's order did not see each other's changes.
        await commitOrderWrite(tx, ctx, state, collected, input.idempotencyKey);
      } catch (err) {
        // Optimistic concurrency: a (streamId, seq) collision, or another
        // device's draft created first.
        if (isUniqueViolation(err) || err instanceof ConcurrentDraftError) {
          ctx.log.warn(
            {
              streamId: state.streamId,
              skuId: input.skuId,
              userId: ctx.session!.userId,
              seq: state.seq,
            },
            'order.adjustItem race (concurrent writers) — deciding again',
          );
          // Raw, so withOrderWriteRetry runs the whole write again.
          throw err;
        }
        ctx.log.error(
          {
            err: err instanceof Error ? err.message : String(err),
            streamId: state.streamId,
            skuId: input.skuId,
            userId: ctx.session!.userId,
          },
          'order.adjustItem failed',
        );
        throw err;
      }
      return {
        sessionId: state.streamId,
        lastSeq: state.seq,
        applied: collected.map((e) => e.type),
      };
    });
  }),

  /**
   * @deprecated ORD-20 (2026-10-30): neither the web app nor Fine calls this;
   * logged when called so it can be removed once nothing does.
   */
  setNote: authedProcedure.input(SetNoteInputSchema).mutation(async ({ ctx, input }) => {
    logger.warn({ procedure: 'order.setNote', orgId: ctx.session?.orgId }, 'deprecated procedure called');
    return runSimpleCommand(ctx, input.sessionId, (state, perms) =>
      decide(state, {
        type: 'SetNote',
        skuId: input.skuId,
        note: input.note,
        actor: buildActor(ctx, state, perms),
        targetMemberId: input.targetMemberId,
      }),
    );
  }),

  /**
   * Session-level free-text note ("其他物品"). M1.8 (2026-05-07).
   * Mirrors setNote's flow but with no skuId/targetMemberId — the
   * note belongs to the session. Same edit gate as line items
   * (only the session owner during draft/rejected, claimer during
   * submitted-with-claim review).
   */
  setSessionNote: authedProcedure
    .input(SetSessionNoteInputSchema)
    .mutation(async ({ ctx, input }) => {
      // @deprecated ORD-20 (2026-10-30): no client calls this; see setNote.
      logger.warn(
        { procedure: 'order.setSessionNote', orgId: ctx.session?.orgId },
        'deprecated procedure called',
      );
      return runSimpleCommand(ctx, input.sessionId, (state, perms) =>
        decide(state, {
          type: 'SetSessionNote',
          note: input.note,
          actor: buildActor(ctx, state, perms),
        }),
      );
    }),

  /**
   * Replace the session's structured "其他物品" extras list. M3.16-C
   * (2026-05-16). Sibling of setSessionNote — same edit gate, same
   * realtime fanout. Atomic: the payload IS the new list.
   */
  setSessionExtras: authedProcedure
    .input(SetSessionExtrasInputSchema)
    .mutation(async ({ ctx, input }) => {
      // ORD-06: decided again when it loses a race for the stream or for
      // today's draft, as adjustItem is (withOrderWriteRetry).
      return withOrderWriteRetry(ctx, async (tx) => {
        // 2026-10-21 audit CA-27: two addressing forms.
        //   - sessionId:       edit that session (original shape; also
        //                      how a reviewer would reach someone else's).
        //   - storeId (+date): the caller's OWN draft for that day,
        //                      resolved and lazy-created exactly like
        //                      adjustItem's self-edit — so "only items
        //                      not in the catalog" orders no longer need
        //                      a throwaway SKU tap to get a session.
        let storeId: string;
        let existing: Awaited<ReturnType<typeof loadSession>> | undefined;
        if (input.sessionId) {
          existing = await loadSession(tx, ctx.session!.orgId, input.sessionId);
          storeId = existing.storeId;
        } else {
          storeId = input.storeId!;
          const store = await tx.query.stores.findFirst({
            where: (st, { eq: eq2, and: and2 }) =>
              and2(eq2(st.id, storeId), eq2(st.orgId, ctx.session!.orgId)),
          });
          if (!store) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'auth.errors.storeForbidden' });
          }
          if (!store.isActive) {
            throw new TRPCError({
              code: 'PRECONDITION_FAILED',
              message: 'auth.errors.storeArchived',
            });
          }
        }
        await assertActorAssignedToStore(
          tx,
          ctx.session!.memberId,
          storeId,
          ctx.session!.permissions,
        );
        const effectivePerms = await effectivePermissionsForStore(
          tx,
          ctx.session!.memberId,
          storeId,
          ctx.session!.permissions,
        );
        const today = await loadStoreToday(tx, ctx.session!, storeId);
        const date = input.date ?? today;
        if (!existing) {
          existing = await findSelfEditSession(
            tx,
            ctx.session!.orgId,
            storeId,
            ctx.session!.memberId,
            date,
          );
        }

        const out: OrderEvent[] = [];
        let state: OrderState;
        let seen: OrderEvent[] = [];
        if (existing) {
          seen = await readOrderEvents(tx, existing.id);
          state = replay(existing.id, seen);
        } else {
          // Clearing extras on a session that doesn't exist is a no-op —
          // never start an empty draft for it.
          if (input.extras.length === 0) return { sessionId: null, lastSeq: 0 };
          assertNotStaleOfflineCreate(input.date, today);
          const fresh = emptyState(randomUUID());
          state = decideInto(fresh, out, {
            type: 'StartDraft',
            orgId: ctx.session!.orgId,
            storeId,
            orderDate: date,
            actor: buildActor(ctx, fresh, effectivePerms),
          });
        }
        state = decideInto(state, out, {
          type: 'SetSessionExtras',
          extras: input.extras,
          actor: buildActor(ctx, state, effectivePerms),
        });
        if (out.length === 0) return { sessionId: state.streamId, lastSeq: state.seq };
        // Review ORD-15: the list replaces the one saved, so it is refused
        // when someone else changed the order after the version the caller
        // saw (`expectedSeq`). The web app does not send it: only the
        // owner edits a draft, and a queued save replayed after a manager
        // withdrew the order would be refused and lost.
        if (existing) assertSeenLatest(seen, input.expectedSeq, ctx.session!.userId);
        await commitOrderWrite(tx, ctx, state, out);
        return { sessionId: state.streamId, lastSeq: state.seq };
      });
    }),

  /**
   * Purchaser updates one extra row's outcome during a run.
   * M3.37 (2026-05-19, Wave2 #5). Changes one row of the session's
   * extras instead of replacing the whole list; the run page hears of it
   * through run.changed (commitOrderWrite).
   *
   * Authorization: domain layer enforces `run.purchase` and session
   * status `in_run`. We still run the store-scope assertion so a
   * member can't reach into another store's session.
   */
  markExtraStatus: authedProcedure
    .input(MarkExtraStatusInputSchema)
    .mutation(async ({ ctx, input }) => {
      // APR-18: the row is addressed by its index, so a caller that read an
      // older version can name the wrong one. Refused when someone else
      // changed the order since the version the caller saw; the caller's
      // own marks in between (several taps in a row) do not count, and a
      // repeat of the same mark writes nothing. No bot or email message:
      // staff need no ping for each mark.
      return runSimpleCommand(
        ctx,
        input.sessionId,
        (state, perms) =>
          decide(state, {
            type: 'MarkExtraStatus',
            extraIndex: input.extraIndex,
            status: input.status,
            actor: buildActor(ctx, state, perms),
          }),
        { expectedSeq: input.expectedSeq },
      );
    }),

  /**
   * Autocomplete suggestions for the "其他物品" name field. Returns up
   * to 20 distinct names this store has used in the last 30 days,
   * ordered by frequency. Powers the OrderPage ExtrasEditor's name
   * dropdown.
   *
   * Scope: PER STORE — a chain spans multiple stores but each kitchen
   * has its own quirks (Tashkent's "辣椒粉" ≠ Seoul's). Cross-store
   * suggestions would leak operational habits between locations.
   */
  extrasSuggestions: authedProcedure
    .input(ExtrasSuggestionsInputSchema)
    .query(async ({ ctx, input }) => {
      return ctx.withOrg(async (tx) => {
        await assertActorAssignedToStore(
          tx,
          ctx.session!.memberId,
          input.storeId,
          ctx.session!.permissions,
        );
        // jsonb_array_elements unpacks the extras_json array per
        // session, then we GROUP BY the name. The 30-day window
        // mirrors the historical price report; long enough to cover
        // seasonal items, short enough that stale typos drop off.
        // D.1 (M3.39, 2026-05-20): the cutoff is now org-tz-aware —
        // previously `current_date` here resolved to UTC midnight,
        // dropping rows from the user's calendar yesterday whenever
        // the API was hit between 00:00 and (org-offset) UTC.
        type Row = { name: string; cnt: number };
        const search = (input.search ?? '').trim().toLowerCase();
        const today = orgToday(ctx.session);
        const rows = await tx.execute<Row>(sql`
          -- ORD-17 (2026-10-30): grouped case-insensitively but returned as
          -- people last wrote it (picking a suggestion lower-cased the
          -- name); drafts are left out, so half-typed autosaves ("laun")
          -- do not become suggestions.
          SELECT (array_agg(elem->>'name' ORDER BY s.updated_at DESC))[1] AS name,
                 count(*)::int AS cnt
          FROM read_model.order_sessions_v s
          CROSS JOIN LATERAL jsonb_array_elements(s.extras_json) AS elem
          WHERE s.org_id = ${ctx.session!.orgId}::uuid
            AND s.store_id = ${input.storeId}::uuid
            AND s.status <> 'draft'
            AND s.order_date >= (${today}::date - interval '30 days')
            AND elem->>'name' IS NOT NULL
            ${search ? sql`AND lower(elem->>'name') LIKE ${'%' + search.replace(/[\\%_]/g, (c) => `\\${c}`) + '%'}` : sql``}
          GROUP BY lower(elem->>'name')
          ORDER BY cnt DESC, name ASC
          LIMIT 20
        `);
        return rows.map((r) => ({ name: r.name, count: r.cnt }));
      });
    }),

  // M1.20: idempotent — submitting twice with the same key returns
  // the prior result instead of double-firing the approval workflow.
  submit: idempotentMutation.input(SimpleSessionCommandSchema).mutation(async ({ ctx, input }) =>
    runSimpleCommand(ctx, input.sessionId, (state, perms) =>
      decide(state, { type: 'Submit', actor: buildActor(ctx, state, perms) }),
    ),
  ),

  claim: authedProcedure.input(SimpleSessionCommandSchema).mutation(async ({ ctx, input }) =>
    runSimpleCommand(ctx, input.sessionId, (state, perms) =>
      decide(state, { type: 'Claim', actor: buildActor(ctx, state, perms) }),
    ),
  ),

  // Review ORD-16 (2026-11): the input is the order's id alone. It was
  // written as a command with a `reason` and `expectedSeq` that were then
  // picked away, so neither ever arrived.
  releaseClaim: authedProcedure
    .input(SessionDetailInputSchema)
    .mutation(async ({ ctx, input }) =>
      runSimpleCommand(ctx, input.sessionId, (state, perms) =>
        decide(state, { type: 'ReleaseClaim', reason: 'manual', actor: buildActor(ctx, state, perms) }),
      ),
    ),

  /** APR-13 (2026-10-30): "take over" released someone's claim and left
   *  the order unclaimed, so a third approver could grab it before the
   *  one who asked tapped Claim. Release and claim are one write now.
   *
   *  RE-APR-2 (2026-10-30): it takes over the claim the caller saw and
   *  no other. Two approvers taking over at once both used to hear
   *  "you took over": the loser's retry was decided again and snatched
   *  the claim the winner had just taken. The claimer is pinned — the
   *  one the page showed (`fromMemberId`), or for older clients the one
   *  found on the first attempt — and anyone else holding the claim by
   *  then means alreadyClaimed. The release event names whose claim it
   *  ended. Taking over one's own claim writes nothing. */
  takeOverClaim: authedProcedure.input(TakeOverClaimInputSchema).mutation(async ({ ctx, input }) => {
    let from: string | null | undefined = input.fromMemberId;
    return runSimpleCommand(ctx, input.sessionId, (state, perms, events) => {
      const actor = buildActor(ctx, state, perms);
      if (from === undefined) from = state.claimedByMemberId;
      if (state.claimedByMemberId === actor.memberId) return [];
      if (state.claimedByMemberId && state.claimedByMemberId !== from) {
        throw new TRPCError({ code: 'CONFLICT', message: 'order.errors.alreadyClaimed' });
      }
      // RE-APR-2 (2026-10-31): the approver whose claim was just taken
      // over could take it straight back, and the two could pull it to
      // and fro. Not for TAKEOVER_COOLDOWN_MS after losing it.
      if (state.claimedByMemberId && claimTakenFrom(events, actor.memberId, state.claimedAt)) {
        throw new TRPCError({ code: 'CONFLICT', message: 'order.errors.takeOverCooldown' });
      }
      const released = decide(state, { type: 'ReleaseClaim', reason: 'manual', actor });
      const afterRelease = released.reduce(apply, state);
      return [...released, ...decide(afterRelease, { type: 'Claim', actor })];
    });
  }),

  // 2026-10-21 audit CA-43: `expectedSeq` (the lastSeq the approver's
  // list showed) is checked AFTER decide(), so an idempotent repeat of
  // the same decision (lost-response retry, CA-26) still no-ops instead
  // of tripping on the seq its own first attempt advanced.
  approve: authedProcedure.input(SimpleSessionCommandSchema).mutation(async ({ ctx, input }) =>
    runSimpleCommand(
      ctx,
      input.sessionId,
      (state, perms) => decide(state, { type: 'Approve', actor: buildActor(ctx, state, perms) }),
      { expectedSeq: input.expectedSeq },
    ),
  ),

  reject: authedProcedure.input(RejectInputSchema).mutation(async ({ ctx, input }) =>
    runSimpleCommand(
      ctx,
      input.sessionId,
      (state, perms) =>
        decide(state, { type: 'Reject', reason: input.reason, actor: buildActor(ctx, state, perms) }),
      { expectedSeq: input.expectedSeq },
    ),
  ),

  withdraw: authedProcedure.input(SimpleSessionCommandSchema).mutation(async ({ ctx, input }) =>
    // Review ORD-29 (2026-11): the check for another draft, its archiving
    // and the withdrawal are one write, decided again when it loses a race
    // (a draft opened in between). They were three transactions, and any
    // failure of the archiving, a database error included, was answered
    // withdrawDraftOpen.
    withOrderWriteRetry(ctx, async (tx) => {
      const { session, perms, state } = await openSessionForWrite(tx, ctx, input.sessionId);
      const out: OrderEvent[] = [];
      // Decided first, so an order that cannot be withdrawn (claimed by a
      // reviewer) says so rather than asking for the other draft.
      const after = decideInto(state, out, {
        type: 'Withdraw',
        actor: buildActor(ctx, state, perms),
      });
      if (out.length === 0) return { lastSeq: state.seq };
      // ORD-5 (2026-10-30): a withdrawn batch becomes its author's draft
      // again, but one person has one draft per store and day. With another
      // draft open the projection hit that unique index and answered
      // "edited by someone else". Say what to do instead.
      const owner = session.initiatedByMemberId;
      const [other] = owner
        ? await tx
            .select({ id: s.orderSessionsV.id })
            .from(s.orderSessionsV)
            .where(
              and(
                eq(s.orderSessionsV.orgId, ctx.session!.orgId),
                eq(s.orderSessionsV.storeId, session.storeId),
                eq(s.orderSessionsV.orderDate, session.orderDate),
                eq(s.orderSessionsV.initiatedByMemberId, owner),
                eq(s.orderSessionsV.status, 'draft'),
                ne(s.orderSessionsV.id, session.id),
              ),
            )
            .limit(1)
        : [];
      if (other) {
        // RE-ORD-5 (2026-10-30): a draft its author has emptied no longer
        // blocks: it is archived and the withdrawal goes on. One with
        // content still blocks, and so does anyone else's.
        if (owner !== ctx.session!.memberId) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: 'order.errors.withdrawDraftOpen',
          });
        }
        const draft = replay(other.id, await readOrderEvents(tx, other.id));
        let archived: OrderEvent[];
        try {
          archived = decide(draft, {
            type: 'Archive',
            reason: 'empty_draft',
            actor: buildActor(ctx, draft, perms),
          });
        } catch (err) {
          if (err instanceof DomainError && err.i18nKey === 'order.errors.cannotArchive') {
            throw new TRPCError({
              code: 'PRECONDITION_FAILED',
              message: 'order.errors.withdrawDraftOpen',
            });
          }
          rethrowDomainError(err);
        }
        if (archived.length > 0) {
          await commitOrderWrite(tx, ctx, archived.reduce(apply, draft), archived);
        }
      }
      await commitOrderWrite(tx, ctx, after, out);
      return { lastSeq: after.seq };
    }),
  ),

  // D12 (2026-10-31): the approval toast's undo sends the lastSeq its
  // approval returned, so it only goes through while nobody else has
  // touched the order since. The approved tab's button sends none.
  unapprove: authedProcedure.input(UnapproveInputSchema).mutation(async ({ ctx, input }) =>
    runSimpleCommand(
      ctx,
      input.sessionId,
      (state, perms) =>
        decide(state, { type: 'Unapprove', reason: input.reason, actor: buildActor(ctx, state, perms) }),
      { expectedSeq: input.expectedSeq },
    ),
  ),
});

/** RE-APR-2: how long an approver whose claim was taken over must wait
 *  before taking it back. The claim timeout still frees an idle one. */
export const TAKEOVER_COOLDOWN_MS = 60_000;

/**
 * RE-APR-2: was the current claim (taken at `claimedAt`) taken over from
 * `memberId` less than TAKEOVER_COOLDOWN_MS ago? The take-over writes
 * ClaimReleased{reason:'override', fromMemberId} then Claimed.
 */
export function claimTakenFrom(
  events: OrderEvent[],
  memberId: string,
  claimedAt: Date | string | null,
  now: number = Date.now(),
): boolean {
  if (!claimedAt || now - new Date(claimedAt).getTime() >= TAKEOVER_COOLDOWN_MS) return false;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type !== 'ClaimReleased') continue;
    const p = e.payload as { reason?: string; fromMemberId?: string };
    return p.reason === 'override' && p.fromMemberId === memberId;
  }
  return false;
}

async function runSimpleCommand(
  ctx: RequestContext,
  sessionId: string,
  produce: (state: OrderState, perms: ReadonlySet<string>, events: OrderEvent[]) => OrderEvent[],
  opts: { expectedSeq?: number | undefined } = {},
): Promise<{ lastSeq: number }> {
  // APR-19 (2026-10-30): a write that lost the race for the stream (two
  // approvers claiming at once) is decided again on the fresh state, so
  // the loser hears "already claimed by someone" rather than "edited by
  // someone else — retry".
  return withOrderWriteRetry(ctx, async (tx) => {
    const { perms, events, state } = await openSessionForWrite(tx, ctx, sessionId);
    try {
      const out = produce(state, perms, events);
      if (out.length === 0) return { lastSeq: state.seq };
      assertSeenLatest(events, opts.expectedSeq, ctx.session!.userId);
      const after = out.reduce(apply, state);
      await commitOrderWrite(tx, ctx, after, out);
      return { lastSeq: after.seq };
    } catch (err) {
      // Surface the failure in journalctl so we can diagnose silent-fail
      // reports without having to attach a debugger to the user's phone.
      ctx.log.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          domainCode: err instanceof DomainError ? err.code : undefined,
          i18nKey: err instanceof DomainError ? err.i18nKey : undefined,
          sessionId,
          userId: ctx.session?.userId,
        },
        'order.runSimpleCommand failed',
      );
      if (err instanceof DomainError) rethrowDomainError(err);
      // A unique violation goes up as-is: withOrderWriteRetry decides it
      // again, then answers CONFLICT if it keeps losing.
      throw err;
    }
  });
}

async function loadSession(db: DB, orgId: string, sessionId: string) {
  const row = await db.query.orderSessionsV.findFirst({
    where: (sess, { eq: eq2, and: and2 }) =>
      and2(eq2(sess.id, sessionId), eq2(sess.orgId, orgId)),
  });
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'order.errors.sessionMissing' });
  return row;
}

