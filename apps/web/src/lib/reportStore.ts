/**
 * CMP-HIS-1 (2026-10-31): which store History and Finance start on.
 *
 * Both used to show every store's money under a top bar that named one
 * store ("Central Kitchen" above a two-store total), so the reader took
 * the sum for that store. They now start on the store picked in the top
 * bar, and on all stores only when "all stores" is picked there (or the
 * picked store is not one the reader may see the report for — the server
 * would refuse it).
 *
 * Kept free of React so it can be unit-tested.
 */
export type StoreContextLike =
  | { kind: 'specific'; storeId: string }
  | { kind: 'all' }
  | { kind: 'none' };

export interface ReportStoreOptions {
  /**
   * History (2026-12): a reader of several stores starts on all of them.
   * A purchaser buys for every store and an owner pays for every store;
   * both opened History on one store's share of the night, in the place
   * where the night's spend is read. A reader of one store still starts
   * on it. The page's own chips say which store a total is for.
   */
  allWhenSeveral?: boolean;
}

/** '' means all the stores the reader may see. */
export function defaultReportStore(
  context: StoreContextLike,
  readableStores: ReadonlyArray<{ id: string }> | undefined,
  options: ReportStoreOptions = {},
): string {
  if (context.kind !== 'specific' || !readableStores) return '';
  if (options.allWhenSeveral && readableStores.length > 1) return '';
  return readableStores.some((store) => store.id === context.storeId) ? context.storeId : '';
}
