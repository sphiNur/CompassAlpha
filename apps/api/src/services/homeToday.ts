/**
 * `home.today` (roadmap P2-05): what waits for one person, in every store
 * they work in. Read from the read models each time it is asked; nothing
 * is stored.
 *
 * Every kind follows the permission the page behind it checks, as it is
 * effective in each store (roles plus allow and deny overrides):
 *
 *   approve   order.approve or order.claim at the store; one per store and day
 *   receive   delivery.confirm at a store the person belongs to
 *   dayclose  settlement.record at a store the person belongs to
 *   buy       run.purchase, in the stores they may start a purchase for
 *   purchase  run.purchase; a run nobody else holds
 *   enroll    attendance.manage at the store
 *
 * Receiving goods and closing the day are the store's own work, so they
 * are listed for the people of the store, not for whoever holds the
 * permission everywhere: someone who runs the organisation would
 * otherwise have every store's close on their list all day.
 *
 * Money: an estimate is worked out only for stores where prices.view is
 * effective for the reader, and a sum over several stores only when it
 * is in every one of them. Otherwise the amount is null.
 */
import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { HomeToday, OpenRunStatus, Todo } from '@compass/contracts/home';
import { TODO_ORDER } from '@compass/contracts/home';
import { milliQty, qtyMilli } from '@compass/contracts/quantity';
import { schema as s, type DB } from '@compass/db';
import { priceStoreIds, pricesVisibleFor } from './priceRedaction';
import { estimateLines, loadSkuLastPrices } from './priceStats';
import {
  getActorStoreIdsForPermission,
  loadAssignedStoreIds,
  resolveRunCreateStoreScope,
} from './storeScope';
import { storeToday } from './timeZone';

export interface TodaySession {
  orgId: string;
  memberId: string;
  orgTimezone: string;
  permissions: ReadonlySet<string>;
  roleSlugs: ReadonlySet<string>;
}

const OPEN_RUN: readonly OpenRunStatus[] = ['planned', 'purchasing', 'delivering', 'amending'];

/** Is `storeId` in a scope where null means every store? */
const within = (scope: readonly string[] | null, storeId: string) =>
  scope === null || scope.includes(storeId);

/** A store filter for a scope where null means every store. */
function inScope(column: Parameters<typeof inArray>[0], scope: readonly string[] | null) {
  if (scope === null) return undefined;
  // No store has this id; keeps `inArray` from meeting an empty list.
  return inArray(column, scope.length > 0 ? [...scope] : ['00000000-0000-0000-0000-000000000000']);
}

export async function homeToday(
  tx: DB,
  session: TodaySession,
  now = new Date(),
): Promise<HomeToday> {
  const { orgId, memberId, permissions } = session;
  const has = (key: string) => permissions.has(key);
  const scopeOf = (key: Parameters<typeof getActorStoreIdsForPermission>[2]) =>
    getActorStoreIdsForPermission(tx, memberId, key, permissions);
  const none: string[] = [];

  // The flat permission set says "somewhere"; where, is asked per key.
  const [approve, claim, receive, close, enroll, buy, own, priceStores] = await Promise.all([
    has('order.approve') ? scopeOf('order.approve') : none,
    has('order.claim') ? scopeOf('order.claim') : none,
    has('delivery.confirm') ? scopeOf('delivery.confirm') : none,
    has('settlement.record') ? scopeOf('settlement.record') : none,
    has('attendance.manage') ? scopeOf('attendance.manage') : none,
    has('run.purchase') ? resolveRunCreateStoreScope(tx, session) : none,
    loadAssignedStoreIds(tx, memberId),
    has('prices.view') ? priceStoreIds(tx, session) : none,
  ]);
  const review = approve === null || claim === null ? null : [...new Set([...approve, ...claim])];
  /** The store's own work: where the permission holds and the person belongs. */
  const ofOwn = (scope: readonly string[] | null) => own.filter((id) => within(scope, id));
  const receiveAt = ofOwn(receive);
  const closeAt = ofOwn(close);

  const reviews = review === null || review.length > 0;
  const buys = has('run.purchase');

  const [waiting, arrivals, runs, faces, stores] = await Promise.all([
    // Orders that wait: for review (not held by another reviewer), or
    // reviewed and on no purchase yet.
    reviews || buys
      ? tx
          .select({
            id: s.orderSessionsV.id,
            storeId: s.orderSessionsV.storeId,
            orderDate: s.orderSessionsV.orderDate,
            status: s.orderSessionsV.status,
          })
          .from(s.orderSessionsV)
          .where(
            and(
              eq(s.orderSessionsV.orgId, orgId),
              or(
                reviews
                  ? and(
                      eq(s.orderSessionsV.status, 'submitted'),
                      inScope(s.orderSessionsV.storeId, review),
                      or(
                        isNull(s.orderSessionsV.claimedByMemberId),
                        eq(s.orderSessionsV.claimedByMemberId, memberId),
                      ),
                    )
                  : undefined,
                buys
                  ? and(
                      eq(s.orderSessionsV.status, 'approved'),
                      inScope(s.orderSessionsV.storeId, buy),
                    )
                  : undefined,
              ),
            ),
          )
      : [],
    receiveAt.length > 0
      ? tx
          .select({
            runId: s.runItemStoresV.runId,
            storeId: s.runItemStoresV.storeId,
            runDate: s.marketRunsV.runDate,
            lines: sql<number>`count(*)::int`,
          })
          .from(s.runItemStoresV)
          .innerJoin(s.marketRunsV, eq(s.marketRunsV.id, s.runItemStoresV.runId))
          .where(
            and(
              eq(s.marketRunsV.orgId, orgId),
              eq(s.marketRunsV.status, 'delivering'),
              inArray(s.runItemStoresV.storeId, receiveAt),
              isNotNull(s.runItemStoresV.deliveredAt),
              isNull(s.runItemStoresV.confirmedAt),
            ),
          )
          .groupBy(s.runItemStoresV.runId, s.runItemStoresV.storeId, s.marketRunsV.runDate)
      : [],
    buys
      ? tx
          .select({
            id: s.marketRunsV.id,
            runDate: s.marketRunsV.runDate,
            runIndex: s.marketRunsV.runIndex,
            status: s.marketRunsV.status,
          })
          .from(s.marketRunsV)
          .where(
            and(
              eq(s.marketRunsV.orgId, orgId),
              inArray(s.marketRunsV.status, [...OPEN_RUN]),
              or(
                isNull(s.marketRunsV.claimedByMemberId),
                eq(s.marketRunsV.claimedByMemberId, memberId),
              ),
            ),
          )
      : [],
    enroll === null || enroll.length > 0
      ? tx
          .select({
            storeId: s.attendanceFaceEnrollments.storeId,
            people: sql<number>`count(*)::int`,
          })
          .from(s.attendanceFaceEnrollments)
          .where(
            and(
              eq(s.attendanceFaceEnrollments.orgId, orgId),
              eq(s.attendanceFaceEnrollments.status, 'pending'),
              inScope(s.attendanceFaceEnrollments.storeId, enroll),
              // One's own is not one's own to accept (as attendance.faceEnrollDecide).
              session.roleSlugs.has('super_admin')
                ? undefined
                : ne(s.attendanceFaceEnrollments.memberId, memberId),
            ),
          )
          .groupBy(s.attendanceFaceEnrollments.storeId)
      : [],
    tx.query.stores.findMany({
      where: (st, { eq: eq2 }) => eq2(st.orgId, orgId),
      columns: {
        id: true,
        name: true,
        timezone: true,
        businessDayStartsAt: true,
        isActive: true,
        deletedAt: true,
      },
    }),
  ]);
  const storeById = new Map(stores.map((st) => [st.id, st]));
  const nameOf = (storeId: string) => storeById.get(storeId)?.name ?? '';
  const byName = (a: { storeName: string }, b: { storeName: string }) =>
    a.storeName.localeCompare(b.storeName);

  // What the waiting orders hold, and what it would cost at the last
  // prices, for the stores the reader may price.
  const orderIds = waiting.map((o) => o.id);
  const items =
    orderIds.length > 0
      ? await tx
          .select({
            sessionId: s.orderItemsV.sessionId,
            skuId: s.orderItemsV.skuId,
            qty: s.orderItemsV.qty,
          })
          .from(s.orderItemsV)
          .where(inArray(s.orderItemsV.sessionId, orderIds))
      : [];
  /** order → product → thousandths (several people may add the same product). */
  const linesOf = new Map<string, Map<string, bigint>>();
  for (const it of items) {
    const qty = qtyMilli(it.qty);
    if (qty <= 0n) continue;
    const lines = linesOf.get(it.sessionId) ?? new Map<string, bigint>();
    lines.set(it.skuId, (lines.get(it.skuId) ?? 0n) + qty);
    linesOf.set(it.sessionId, lines);
  }
  const priced = (storeId: string) => pricesVisibleFor(priceStores, [storeId]);
  const pricedSkus = new Set<string>();
  for (const order of waiting) {
    if (!priced(order.storeId)) continue;
    for (const skuId of linesOf.get(order.id)?.keys() ?? []) pricedSkus.add(skuId);
  }
  const lastPrices = await loadSkuLastPrices(tx, orgId, [...pricedSkus]);
  /** The estimate of some orders, or null when any of their stores may not be priced. */
  const estimate = (orders: typeof waiting): string | null => {
    if (orders.length === 0 || !orders.every((o) => priced(o.storeId))) return null;
    const lines = orders.flatMap((o) =>
      [...(linesOf.get(o.id) ?? [])].map(([skuId, qty]) => ({ skuId, qty: milliQty(qty) })),
    );
    const est = estimateLines(lines, lastPrices);
    return est.known > 0 ? est.total : null;
  };
  /** Different products over some orders: two people ordering rice is one line. */
  const lineCount = (orders: typeof waiting) =>
    new Set(orders.flatMap((o) => [...(linesOf.get(o.id)?.keys() ?? [])])).size;
  const todayAt = (storeId: string) => {
    const store = storeById.get(storeId);
    return store ? storeToday(store, session.orgTimezone, now) : '';
  };

  const todos: Todo[] = [];

  const submitted = waiting.filter((o) => o.status === 'submitted');
  for (const day of new Set(submitted.map((o) => `${o.storeId} ${o.orderDate}`))) {
    const orders = submitted.filter((o) => `${o.storeId} ${o.orderDate}` === day);
    const { storeId, orderDate } = orders[0]!;
    todos.push({
      kind: 'approve',
      storeId,
      storeName: nameOf(storeId),
      date: orderDate,
      orders: orders.length,
      lines: lineCount(orders),
      estimate: estimate(orders),
    });
  }

  for (const row of arrivals) {
    todos.push({
      kind: 'receive',
      storeId: row.storeId,
      storeName: nameOf(row.storeId),
      runId: row.runId,
      runDate: row.runDate,
      lines: row.lines,
    });
  }

  for (const run of [...runs].sort(
    (a, b) => a.runDate.localeCompare(b.runDate) || a.runIndex - b.runIndex,
  )) {
    todos.push({
      kind: 'purchase',
      runId: run.id,
      runDate: run.runDate,
      status: run.status as OpenRunStatus,
    });
  }

  const approved = waiting.filter((o) => o.status === 'approved');
  if (approved.length > 0) {
    todos.push({
      kind: 'buy',
      orders: approved.length,
      stores: new Set(approved.map((o) => o.storeId)).size,
      estimate: estimate(approved),
    });
  }

  if (closeAt.length > 0) {
    const open = closeAt
      .map((id) => storeById.get(id))
      .filter((st): st is NonNullable<typeof st> => !!st && st.isActive && !st.deletedAt)
      .map((st) => ({ storeId: st.id, date: storeToday(st, session.orgTimezone, now) }));
    const filed =
      open.length > 0
        ? await tx
            .select({
              storeId: s.storeDailySettlements.storeId,
              date: s.storeDailySettlements.settlementDate,
            })
            .from(s.storeDailySettlements)
            .where(
              and(
                eq(s.storeDailySettlements.orgId, orgId),
                inArray(
                  s.storeDailySettlements.storeId,
                  open.map((o) => o.storeId),
                ),
                inArray(s.storeDailySettlements.settlementDate, [
                  ...new Set(open.map((o) => o.date)),
                ]),
              ),
            )
        : [];
    const done = new Set(filed.map((f) => `${f.storeId} ${f.date}`));
    for (const o of open) {
      if (done.has(`${o.storeId} ${o.date}`)) continue;
      todos.push({
        kind: 'dayclose',
        storeId: o.storeId,
        storeName: nameOf(o.storeId),
        date: o.date,
      });
    }
  }

  for (const row of faces) {
    if (!row.storeId || row.people <= 0) continue;
    todos.push({
      kind: 'enroll',
      storeId: row.storeId,
      storeName: nameOf(row.storeId),
      date: todayAt(row.storeId),
      people: row.people,
    });
  }

  // By kind, then by store name, then by day: the same order every time.
  const rank = (t: Todo) => TODO_ORDER.indexOf(t.kind);
  const dayOf = (t: Todo) => ('date' in t ? t.date : 'runDate' in t ? t.runDate : '');
  todos.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      ('storeName' in a && 'storeName' in b ? byName(a, b) : 0) ||
      dayOf(a).localeCompare(dayOf(b)),
  );
  return { at: now.toISOString(), todos };
}
