/**
 * Whose orders the Approval page, its badge and the cold-start landing
 * count.
 *
 * They followed the store picked for the rest of the app. Someone who
 * approves for several stores and had last worked in one of them saw "no
 * orders waiting" and no badge while the other stores' orders waited; the
 * way out was to pick "All stores" in settings, which only an org admin
 * can. Approving is not done one store at a time, so for these people the
 * queue is all the stores they approve for, grouped by store.
 *
 * A person who approves for one store is unchanged: that store's queue
 * when it is the store picked, nothing otherwise (the server's rule).
 *
 * Pure; tests in __tests__/approvalScope.test.ts.
 */
import type { AuthSession } from '../stores/authStore';
import { hasStorePermission } from './storePermission';

type Session = Pick<AuthSession, 'permissions' | 'storePermissions' | 'stores'>;
type StoreCtx = { kind: 'specific'; storeId: string } | { kind: 'all' } | { kind: 'none' };

/** The stores where this person approves or claims orders (the server's scope). */
export function approverStoreIds(session: Session | null | undefined): string[] {
  if (!session) return [];
  return session.stores
    .filter(
      (store) =>
        hasStorePermission(session, store.id, 'order.approve') ||
        hasStorePermission(session, store.id, 'order.claim'),
    )
    .map((store) => store.id);
}

/**
 * The store filter for `order.pendingList` and `nav.counts`:
 *   - null             — no store at all: do not ask;
 *   - {}               — every store this person approves for;
 *   - { storeId }      — that store only.
 */
export function approvalStoreFilter(
  session: Session | null | undefined,
  context: StoreCtx,
): { storeId: string } | Record<string, never> | null {
  if (context.kind === 'none') return null;
  if (context.kind === 'all') return {};
  return approverStoreIds(session).length >= 2 ? {} : { storeId: context.storeId };
}

/** Whether `filter` is one store (the cards then need no store name). */
export function isOneStore(
  filter: { storeId: string } | Record<string, never> | null,
): filter is { storeId: string } {
  return filter !== null && 'storeId' in filter;
}

/**
 * Rows grouped by store, the stores in the person's own order (a store not
 * in it goes last), the rows of a store in the order they came.
 */
export function groupedByStore<T extends { storeId: string }>(
  rows: readonly T[],
  storeOrder: readonly string[],
): Array<{ storeId: string; rows: T[] }> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.storeId);
    if (group) group.push(row);
    else groups.set(row.storeId, [row]);
  }
  const rank = (storeId: string) => {
    const at = storeOrder.indexOf(storeId);
    return at === -1 ? storeOrder.length : at;
  };
  return [...groups.entries()]
    .map(([storeId, list]) => ({ storeId, rows: list }))
    .sort((a, b) => rank(a.storeId) - rank(b.storeId));
}
