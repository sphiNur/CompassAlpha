/**
 * Plain limits and date helpers, with no zod import.
 *
 * P-5 (2026-10-31): the web imported ORDER_QTY_MAX from the package
 * barrel; every schema module calls `z.object(...)` at the top level,
 * which the bundler must keep, so the whole of zod and every schema
 * landed in the web's main chunk for one number. Web code imports these
 * from `@compass/contracts/limits`; `schemas/common.ts` re-exports them,
 * so server imports from the barrel are unchanged.
 */

/**
 * ORD-9 (2026-10-30): an order line quantity. A mistyped 1,000,000,000
 * overflowed numeric(12,3) as a 500, and 9,999,999 kg was saved without
 * a word. A million of anything per line is far beyond a kitchen order.
 */
export const ORDER_QTY_MAX = 999_999.999;

/**
 * CLS-14 / CLS-19 (2026-10-30, user decision): how far back a new daily
 * close or a back-filled sale may be dated.
 */
export const BACKDATE_LIMIT_DAYS = 90;

/** A calendar date `days` before `isoDate` (YYYY-MM-DD in, out). */
export function isoDateDaysBefore(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/** SKU units (2026-07-30): the fixed vocabulary; `SkuUnitSchema` is built from it. */
export const SKU_UNITS = ['kg', 'L', 'pcs', 'pack', 'bunch', 'box', 'roll', 'pair'] as const;

/**
 * The units an off-catalog order line ("other items") may name (M3.34):
 * every SKU unit, and g and ml. `CanonicalUnitSchema` is built from it and
 * the order page lists it (ORD-13, 2026-11-11: the page kept its own copy,
 * which went without `box` when R2-COPY-3 added it here).
 */
export const CANONICAL_UNITS = [
  'kg',
  'g',
  'L',
  'ml',
  'pcs',
  'pack',
  'pair',
  'bunch',
  'roll',
  'box',
] as const;

export function isCanonicalUnit(unit: string): unit is (typeof CANONICAL_UNITS)[number] {
  return (CANONICAL_UNITS as readonly string[]).includes(unit);
}

/** Units counted in whole numbers: "1.5 pcs" or "1.5 boxes" is a typo. */
export const WHOLE_NUMBER_UNITS: ReadonlySet<string> = new Set([
  'pcs',
  'pack',
  'pair',
  'bunch',
  'roll',
  'box',
]);

/** SKU steps (M3.14): the canonical +/- grid; `SkuStepSchema` is built from it. */
export const SKU_STEPS = ['0.5', '1', '10', '50', '100'] as const;

/**
 * ADM2-09 (2026-11-11): the longest text each catalog field takes. The
 * input schemas (`schemas/catalog.ts`) and the admin forms' `maxLength`
 * read the same numbers, so a form can't take text the server refuses.
 */
export const CATALOG_TEXT_MAX = {
  /** A name in one language; also a supplier name and an expense label. */
  name: 200,
  skuCode: 64,
  categorySlug: 64,
  dishCode: 32,
  unitHint: 32,
  phone: 32,
  telegram: 64,
  address: 500,
  notes: 1000,
} as const;

/**
 * RE-ENG-1 / BUY-15 (2026-10-30): a purchase price the column stores —
 * numeric(14,2): above 0, at most 12 digits and 2 decimals.
 * `PurchasePriceSchema` uses the same rule.
 */
export const PURCHASE_PRICE_RE = /^\d{1,12}(\.\d{1,2})?$/;

export function isPurchasePrice(v: string): boolean {
  return PURCHASE_PRICE_RE.test(v) && Number(v) > 0;
}

/**
 * M1.17 / ADM1-14 (2026-11-10): an organisation's tax rate, in percent:
 * numeric(5,2), so at most 3 digits before the point and 2 after, and no
 * more than TAX_RATE_MAX_PCT. 50% is about the legal ceiling everywhere
 * (Hungary's 27% is the highest standard VAT); anything higher is almost
 * certainly a typo. orgFinanceUpdate and the finance sheet ask
 * taxRateProblem, so the sheet can say what is wrong before Save.
 */
export const TAX_RATE_RE = /^\d{1,3}(\.\d{1,2})?$/;
export const TAX_RATE_MAX_PCT = 50;

export type TaxRateProblem = 'format' | 'range';

export function taxRateProblem(value: string): TaxRateProblem | null {
  if (!TAX_RATE_RE.test(value)) return 'format';
  return Number(value) > TAX_RATE_MAX_PCT ? 'range' : null;
}

/** The catalog key the server and the finance sheet show for each problem. */
export const TAX_RATE_MESSAGE = {
  format: 'admin.errors.taxRateFormat',
  range: 'admin.errors.taxRateOutOfRange',
} as const satisfies Record<TaxRateProblem, string>;

/**
 * The tax rate as the finance sheet sends it. The field hands over its
 * reading ("12,5" arrives as "12.5"); a number still being typed ("12.",
 * ".5") goes in the form TAX_RATE_RE takes ("12", "0.5"). Anything else
 * is left as it is, for taxRateProblem to name.
 */
export function taxRateToSend(text: string): string {
  return /^(\d+\.?\d*|\.\d+)$/.test(text) ? String(Number(text)) : text;
}

/**
 * Review ADM1-26 (2026-11-12): a role's or a category's identifier is
 * lowercase Latin letters, digits and hyphens. The forms say so while it
 * is typed, and roleCreate and the category schemas refuse the rest with
 * the same sentence. Their refusal used to be English the app cannot
 * show, so the form gave its general failure sentence instead.
 */
export const SLUG_RE = /^[a-z0-9-]+$/;

/** The catalog key the server and the form show for a refused identifier. */
export const SLUG_MESSAGE = {
  role: 'admin.errors.roleSlugInvalid',
  category: 'admin.errors.categorySlugInvalid',
} as const;

/**
 * DX-ADM-5 / review ADM1-26: a Telegram user id is 4–15 digits. The
 * invite form names the problem while it is typed (tgIdProblem in the
 * web); the server refuses the rest with the same sentence.
 */
export const TG_USER_ID_RE = /^\d{4,15}$/;
export const TG_USER_ID_MESSAGE = 'admin.errors.tgIdInvalid';

/** CLS-19 (2026-10-30): a stocktake count has at most 8 integer digits. */
export const STOCKTAKE_COUNT_MAX = 99_999_999.999;

export type StocktakeCountProblem = 'empty' | 'negative' | 'notNumber' | 'decimals' | 'tooLarge';

/**
 * DX-INV-1 (2026-11-01): why a counted on-hand quantity can't be saved,
 * or null when it can. Empty, negative, letters, four decimals and a huge
 * number were all answered "quantity too large". The server refuses with
 * the matching `inventory.errors.count*` key; the stocktake sheet runs the
 * same check before Save. `value` is the plain decimal text (the web reads
 * the field with readDecimalText first, so "1,5" arrives as "1.5").
 */
export function stocktakeCountProblem(value: string): StocktakeCountProblem | null {
  const v = value.trim();
  if (v === '') return 'empty';
  if (/^-\s*(\d+\.?\d*|\.\d+)$/.test(v) && Number(v) < 0) return 'negative';
  if (!/^(\d+\.?\d*|\.\d+)$/.test(v)) return 'notNumber';
  const [whole = '', fraction = ''] = v.split('.');
  if (fraction.length > 3) return 'decimals';
  if (whole.replace(/^0+(?=\d)/, '').length > 8) return 'tooLarge';
  return null;
}

/** The catalog key the server and the stocktake sheet show for each problem. */
export const STOCKTAKE_COUNT_MESSAGE = {
  empty: 'inventory.errors.countRequired',
  negative: 'inventory.errors.countNegative',
  notNumber: 'inventory.errors.countNotNumber',
  decimals: 'inventory.errors.countDecimals',
  tooLarge: 'inventory.errors.countTooLarge',
} as const satisfies Record<StocktakeCountProblem, string>;

/**
 * D1 (2026-11-13): the most products one count-mode save sends
 * (inventory.stocktakeBatch). The procedure takes one lock per product in
 * its transaction; the web sends a longer count in parts of this size.
 */
export const STOCKTAKE_BATCH_MAX = 500;

/**
 * A quantity as the API takes it: digits, at most three decimals (the
 * numeric(…,3) columns). `PositiveDecimalStringSchema` adds "above 0".
 * Review CONF-10 (2026-11-11): the run, order and receiving screens each
 * wrote the pattern out again.
 */
export const QTY_TEXT_RE = /^\d+(\.\d{1,3})?$/;

/** `value` is a quantity above 0 that the API takes. */
export function isPositiveQty(value: string): boolean {
  return QTY_TEXT_RE.test(value) && Number(value) > 0;
}

/** CLS-19 (2026-10-30): a wastage stays below this, like a stocktake count. */
export const WASTAGE_QTY_LIMIT = 100_000_000;

export type WastageQtyProblem = 'format' | 'tooLarge';

/**
 * Why `value` cannot be the amount of a wastage: a quantity above 0 with
 * at most three decimals, below WASTAGE_QTY_LIMIT. The server and the
 * wastage sheet ask this one function (review CONF-10).
 */
export function wastageQtyProblem(value: string): WastageQtyProblem | null {
  if (!isPositiveQty(value)) return 'format';
  if (Number(value) >= WASTAGE_QTY_LIMIT) return 'tooLarge';
  return null;
}

/** The catalog key the server and the wastage sheet show for each problem. */
export const WASTAGE_QTY_MESSAGE = {
  format: 'common.errors.positiveDecimal',
  tooLarge: 'inventory.errors.qtyTooLarge',
} as const satisfies Record<WastageQtyProblem, string>;

/** The longest note a stocktake or a wastage keeps. */
export const INVENTORY_NOTE_MAX = 500;

/**
 * The reasons a stock movement is booked under (inventory.movements.reason,
 * a varchar the code fills). Review ADM2-34 (2026-11-12): the list lived
 * in the web alone, pointing at the db schema's comment; the stock writes
 * of the inventory router and the stores screen's labels share it now.
 */
export const MOVEMENT_REASONS = [
  'delivery_received',
  'stocktake',
  'wastage',
  'consumption',
  'consumption_reversed',
  'transfer_in',
  'transfer_out',
  'adjustment',
] as const;
export type MovementReason = (typeof MOVEMENT_REASONS)[number];

/**
 * What a maintenance purge deletes, in the app's words (CMP-OPS-6): its
 * preview counts rows by table, `schema.table` (purgePlans.purgeKey), and
 * each table's rows count as one kind. Review ADM2-34 (2026-11-12): the map
 * was the web's, keyed by table names only the API knows, so a renamed or
 * new table quietly became "Other". It is shared now, and an API test
 * fails for a table a purge deletes from that the map lacks.
 */
export const PURGE_KINDS = [
  'orders',
  'orderLines',
  'runs',
  'runLines',
  'runStoreLines',
  'expenses',
  'stockMovements',
  'priceHistory',
  'notifications',
  'pendingMessages',
  'history',
  'appLogs',
  'other',
] as const;
export type PurgeKind = (typeof PURGE_KINDS)[number];

/** The kind of each table a purge deletes from; anything else is "other". */
export const PURGE_KIND_BY_TABLE: Readonly<Record<string, Exclude<PurgeKind, 'other'>>> = {
  'read_model.order_sessions_v': 'orders',
  'read_model.order_items_v': 'orderLines',
  'read_model.market_runs_v': 'runs',
  'read_model.run_items_v': 'runLines',
  'read_model.run_item_stores_v': 'runStoreLines',
  'read_model.run_expenses_v': 'expenses',
  'inventory.movements': 'stockMovements',
  'inventory.price_history': 'priceHistory',
  'ops.notifications': 'notifications',
  'sync.outbox': 'pendingMessages',
  'domain.events': 'history',
  'domain.snapshots': 'history',
  'ops.client_logs': 'appLogs',
};

/** Non-zero counts by kind, in PURGE_KINDS order ("Other" last). */
export function purgeCountsByKind(
  byTable: Record<string, number>,
): Array<{ kind: PurgeKind; n: number }> {
  const sums = new Map<PurgeKind, number>();
  for (const [table, n] of Object.entries(byTable)) {
    if (!(n > 0)) continue;
    const kind = PURGE_KIND_BY_TABLE[table] ?? 'other';
    sums.set(kind, (sums.get(kind) ?? 0) + n);
  }
  return PURGE_KINDS.filter((kind) => sums.has(kind)).map((kind) => ({
    kind,
    n: sums.get(kind)!,
  }));
}

export type RecipeQtyProblem = 'format' | 'notPositive';

/**
 * Why `value` cannot be how much of a product one serving of a dish uses:
 * at most 8 digits and 4 decimals, above 0. `DishIngredientSchema` and
 * the dish editor ask this one function (review CONF-10).
 */
export function recipeQtyProblem(value: string): RecipeQtyProblem | null {
  if (!/^\d{1,8}(\.\d{1,4})?$/.test(value)) return 'format';
  if (!(Number(value) > 0)) return 'notPositive';
  return null;
}

/** The catalog key the server and the dish editor show for each problem. */
export const RECIPE_QTY_MESSAGE = {
  format: 'dishes.errors.qtyTooLarge',
  notPositive: 'dishes.errors.ingredientQtyMustBePositive',
} as const satisfies Record<RecipeQtyProblem, string>;

/**
 * CONF-08 (2026-11-09): an amount in the daily close, stored as
 * numeric(14,2): digits, at most 12 before the point and 2 after; a minus
 * only where the field allows one (the previous procurement's carry);
 * above zero for an expense or wage line. The server's schemas and the
 * close page ask this one function, so their rules cannot drift apart, and
 * the page says which rule a field breaks (DX-CLS-3). `value` is the text
 * as sent; the page trims its fields first.
 */
export type SettlementMoneyProblem =
  | 'empty'
  | 'negative'
  | 'notNumber'
  | 'decimals'
  | 'tooLarge'
  | 'zero';

export function settlementMoneyProblem(
  value: string,
  opts: { signed?: boolean; positive?: boolean } = {},
): SettlementMoneyProblem | null {
  if (value === '') return 'empty';
  const negative = value.startsWith('-');
  const unsigned = negative ? value.slice(1) : value;
  if (!/^\d+(?:\.\d+)?$/.test(unsigned)) return 'notNumber';
  if (negative && !opts.signed) return 'negative';
  const [whole = '', fraction = ''] = unsigned.split('.');
  if (fraction.length > 2) return 'decimals';
  if (whole.length > 12) return 'tooLarge';
  if (opts.positive && !/[1-9]/.test(unsigned)) return 'zero';
  return null;
}

/** CONF-08: the largest amount a daily close total may reach, in cents. */
export const SETTLEMENT_MAX_CENTS = 99_999_999_999_999n;

/** CONF-08: at most this many expense lines, and wage lines, in one close. */
export const SETTLEMENT_DETAIL_ITEMS_MAX = 100;

/**
 * Review CONF-10 (2026-11-11): the rules of a sale, one copy for the API
 * (schemas/sales.ts) and the sales panel, which had its own regex.
 */
/** The most rows sales.list returns, newest first. */
export const SALES_LIST_CAP = 200;

/** The longest reason a sale is voided with. */
export const SALE_VOID_REASON_MAX = 300;

export type SaleQtyProblem = 'notNumber' | 'tooLarge' | 'precision';

/**
 * Why `value` cannot be a sale's servings: it must be a number above 0,
 * below a million (CLS-19: 1e9 servings overflowed the column) and in
 * hundredths, at least 0.01 with at most two decimals (RE-CLS-6: 0.001
 * of a dish deducted 0.000 of every ingredient).
 */
export function saleQtyProblem(value: string): SaleQtyProblem | null {
  const v = value.trim();
  if (!/^\d+(\.\d+)?$/.test(v) || !(Number(v) > 0)) return 'notNumber';
  if (Number(v) >= 1_000_000) return 'tooLarge';
  const [, fraction = ''] = v.split('.');
  if (fraction.length > 2 || Number(v) < 0.01) return 'precision';
  return null;
}

/** The catalog key the API and the sales panel show for each problem. */
export const SALE_QTY_MESSAGE = {
  notNumber: 'sales.errors.qtyFormat',
  tooLarge: 'sales.errors.qtyTooLarge',
  precision: 'sales.errors.qtyPrecision',
} as const satisfies Record<SaleQtyProblem, string>;

/** The face-registration consent text the person agreed to. */
export const ATTENDANCE_FACE_CONSENT_VERSION = 1;

/**
 * Where a phone's fix still places someone at the store: a fix coarser
 * than this cannot, and the phone's own uncertainty counts for up to the
 * slack. The phone checks the same before it opens the camera
 * (2026-11-07), so nobody does the face check only to hear they are too
 * far; the server decides. The rule itself is `locationVerdict`.
 */
export const ATTENDANCE_MAX_ACCURACY_M = 300;
export const ATTENDANCE_ACCURACY_SLACK_M = 50;

/** Where a phone's fix places someone, for a store's clock-in area. */
export type LocationVerdict = 'inside' | 'outside' | 'inaccurate';

/**
 * The one rule for "inside the clock-in area" (review ATT-08,
 * 2026-11-10): the server's at the punch, the phone's before the camera,
 * and the two maps'. They were four copies, and the maps disagreed with
 * the server. `distanceM` is from the area's centre, rounded to the metre
 * as the server stores it; `accuracyM` is the fix's own uncertainty.
 */
export function locationVerdict(fix: {
  distanceM: number;
  accuracyM: number;
  radiusM: number;
}): LocationVerdict {
  if (fix.accuracyM > ATTENDANCE_MAX_ACCURACY_M) return 'inaccurate';
  const slack = Math.min(fix.accuracyM, ATTENDANCE_ACCURACY_SLACK_M);
  return fix.distanceM > fix.radiusM + slack ? 'outside' : 'inside';
}

/**
 * A colleague clocked on someone's phone (owner decision 2026-11-07):
 * for this long the phone that did it can take it back ("not them", the
 * face was taken for the wrong colleague), and that colleague is not
 * clocked again on any phone (a punch sent twice would otherwise be their
 * clock-in and, a minute later, their clock-out).
 */
export const ATTENDANCE_UNDO_WINDOW_MS = 2 * 60_000;

/** A range of whole numbers, both ends included. */
export interface WholeNumberRange {
  min: number;
  max: number;
}

/**
 * A store's clock-in rules, in whole metres and minutes. The policy schema
 * and the settings form read these; the form had its own copies.
 */
export const ATTENDANCE_RADIUS_M = { min: 20, max: 5000 } as const satisfies WholeNumberRange;
export const ATTENDANCE_GRACE_MINUTES = { min: 0, max: 120 } as const satisfies WholeNumberRange;
export const ATTENDANCE_OVERTIME_AFTER_MINUTES = {
  min: 5,
  max: 240,
} as const satisfies WholeNumberRange;

/**
 * A catalog sort position (categories, products, expense templates).
 * CAT-10: the int column takes far more; a million either way is plenty.
 * SortIndexSchema and the catalog editors share it (review NEW-07).
 */
export const SORT_INDEX_RANGE = {
  min: -1_000_000,
  max: 1_000_000,
} as const satisfies WholeNumberRange;

/**
 * The whole number a field holds, when it is one and inside `range`;
 * otherwise null. `value` is the field's normalised text (a number field
 * hands that on). Review NEW-06 (2026-11-11): the attendance form read
 * its fields with `Number()`, so an emptied grace field was 0 minutes and
 * saved as such, and "1e2" was 100. Review NEW-07 (2026-11-12): a minus
 * sign is read where the range goes below zero (sort positions); "-0" is 0.
 */
export function wholeNumberIn(value: string, range: WholeNumberRange): number | null {
  const pattern = range.min < 0 ? /^-?\d{1,9}$/ : /^\d{1,9}$/;
  if (!pattern.test(value)) return null;
  const n = Number(value);
  if (n < range.min || n > range.max) return null;
  return n === 0 ? 0 : n;
}

/**
 * How long after Telegram made a Mini App's sign-in data (`initData`,
 * `auth_date`) the server still accepts it. The web reads it to tell a
 * person whose app has been open longer to close and reopen it.
 */
export const TELEGRAM_INIT_DATA_MAX_AGE_SEC = 86_400;

/**
 * COREAPI-04 (2026-11-09): one `system.log` call carries at most this many
 * client log events. The server refuses a bigger batch and the web sends
 * none: it used to send its whole queue (up to 500) in one call, which was
 * refused and queued again on every flush, so after an outage or an error
 * storm no client log arrived at all. The server, the contracts schema and
 * the web each had a number of their own; they share this one.
 */
export const CLIENT_LOG_BATCH_MAX = 200;

/**
 * And at most this many bytes of JSON: browsers refuse a `keepalive`
 * request body above 64 KiB, and the web sends its logs with keepalive.
 */
export const CLIENT_LOG_BATCH_MAX_BYTES = 60_000;
