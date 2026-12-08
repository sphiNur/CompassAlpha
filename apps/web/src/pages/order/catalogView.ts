/**
 * What the order page's list shows: the catalog, narrowed by a category
 * chip and the search field, or only the order's other items.
 *
 * Owner 2026-12-08: "add other item" sat under the last product, so
 * reaching it meant scrolling the whole catalog. "Other items" is a chip
 * on the pinned category bar now, next to "All"; picking it shows the
 * other items alone. They also stay where they were, under the catalog,
 * while "All" or a category is picked.
 */
export interface CatalogView {
  /** The picked category; null is "All". */
  category: string | null;
  search: string;
  /** Only the other items; the catalog is not listed. */
  extrasOnly: boolean;
}

export const WHOLE_CATALOG: CatalogView = { category: null, search: '', extrasOnly: false };

/** A category chip. Leaves the other items' view; the search stays. */
export function pickCategory(view: CatalogView, category: string): CatalogView {
  return { ...view, category, extrasOnly: false };
}

/**
 * The search field. A search is over the catalog, so typing one leaves
 * the other items' view; clearing the field does not.
 */
export function typeSearch(view: CatalogView, search: string): CatalogView {
  return { ...view, search, extrasOnly: search.trim() ? false : view.extrasOnly };
}

/**
 * The "All" chip. M3.10 (2026-05-16): it clears the search too. A search
 * left in place after a category was dropped kept filtering the wider
 * list, often to nothing, with no obvious way to clear it.
 */
export function showAll(): CatalogView {
  return WHOLE_CATALOG;
}

/** The "Other items" chip: nothing of the catalog is picked or searched. */
export function showExtras(): CatalogView {
  return { category: null, search: '', extrasOnly: true };
}
