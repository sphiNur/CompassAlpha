/**
 * Shared price-history aggregation.
 *
 * Extracted 2026-07-30 from `catalog.skuPriceStats`, which was the only
 * caller until `order.pendingList` needed the same figures to put an
 * estimated value on each approval card. Duplicating the 30-line
 * accumulator in a second router is how the two figures would eventually
 * disagree, so both now read from here. Estimates go by the last price
 * paid since 2026-10-11 (see estimateLines), which the order screens read
 * on its own (loadSkuLastPrices, review ORD-26).
 *
 * Why aggregate in JS rather than SQL: the window logic (last / 7d mean /
 * 30d mean, all from one scan) stays legible, one round-trip covers every
 * SKU asked for, and the optional id filter composes without a second
 * query shape. Volume is bounded by 30 days of observations for the SKUs
 * on screen.
 */
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { estimateOrder, type OrderEstimate, type PaymentMethod } from '@compass/contracts';
import type { DB } from '@compass/db';
import { schema as s } from '@compass/db';

export interface SkuPriceStat {
  skuId: string;
  /**
   * The last purchase's price, rounded to cents (ORD-01): a decimal string
   * with two decimals. Every estimate is made of it.
   */
  lastPrice: string | null;
  lastObservedAt: Date | null;
  avg7d: number | null;
  avg30d: number | null;
  observations30d: number;
}

/** A product's last price paid (see loadSkuLastPrices). */
export interface SkuLastPrice {
  skuId: string;
  /** Rounded to cents (ORD-01): a decimal string with two decimals. */
  lastPrice: string;
  lastObservedAt: Date;
}

/**
 * Aggregate price observations for `skuIds`, or for every SKU in the org
 * when `skuIds` is omitted. Returns a Map keyed by skuId: the last price
 * of each product ever bought, with the averages of the last 30 days.
 *
 * Review ORD-26 (2026-11): an empty list asks for no product and gets
 * none. It used to mean every product, so a caller with nothing to price
 * read the organisation's whole price history.
 *
 * `now` is injectable so callers under test can pin the window instead of
 * racing the wall clock.
 */
export async function loadSkuPriceStats(
  db: DB,
  orgId: string,
  skuIds?: string[],
  now: Date = new Date(),
): Promise<Map<string, SkuPriceStat>> {
  if (skuIds !== undefined && skuIds.length === 0) return new Map();
  const since30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const since7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const obs = await db
    .select({
      skuId: s.priceHistory.skuId,
      unitPrice: s.priceHistory.unitPrice,
      observedAt: s.priceHistory.observedAt,
    })
    .from(s.priceHistory)
    .where(
      and(
        eq(s.priceHistory.orgId, orgId),
        // A corrected or undone purchase's first price was never the price.
        isNull(s.priceHistory.supersededAt),
        gte(s.priceHistory.observedAt, since30),
        // inArray (not `= ANY(...)`): Drizzle's tagged template binds a JS
        // array as ONE parameter and PG then rejects it with "op ANY/ALL
        // (array) requires array on right side". See M3.23-fix.
        skuIds ? inArray(s.priceHistory.skuId, skuIds) : undefined,
      ),
    )
    .orderBy(s.priceHistory.skuId, s.priceHistory.observedAt);

  type Acc = {
    last: { price: string; at: Date } | null;
    sum7: number;
    n7: number;
    sum30: number;
    n30: number;
  };
  const bySku = new Map<string, Acc>();
  for (const r of obs) {
    const price = Number(r.unitPrice);
    if (!Number.isFinite(price)) continue;
    let acc = bySku.get(r.skuId);
    if (!acc) {
      acc = { last: null, sum7: 0, n7: 0, sum30: 0, n30: 0 };
      bySku.set(r.skuId, acc);
    }
    acc.sum30 += price;
    acc.n30 += 1;
    if (r.observedAt >= since7) {
      acc.sum7 += price;
      acc.n7 += 1;
    }
    if (!acc.last || r.observedAt > acc.last.at) {
      acc.last = { price: r.unitPrice, at: r.observedAt };
    }
  }

  const out = new Map<string, SkuPriceStat>();
  for (const [skuId, a] of bySku) {
    out.set(skuId, {
      skuId,
      lastPrice: a.last ? a.last.price : null,
      lastObservedAt: a.last ? a.last.at : null,
      avg7d: a.n7 > 0 ? a.sum7 / a.n7 : null,
      avg30d: a.n30 > 0 ? a.sum30 / a.n30 : null,
      observations30d: a.n30,
    });
  }

  for (const r of await latestPrices(db, orgId, skuIds)) {
    const stat = out.get(r.skuId);
    if (stat) {
      stat.lastPrice = r.lastPrice;
      stat.lastObservedAt = r.lastObservedAt;
    } else {
      out.set(r.skuId, {
        ...r,
        avg7d: null,
        avg30d: null,
        observations30d: 0,
      });
    }
  }
  return out;
}

/**
 * Each product's last price paid, for `skuIds` only (none for an empty
 * list). Review ORD-26 (2026-11): the order screens' estimates are made of
 * this alone, and read 30 days of observations for averages they never
 * used.
 */
export async function loadSkuLastPrices(
  db: DB,
  orgId: string,
  skuIds: string[],
): Promise<Map<string, SkuLastPrice>> {
  if (skuIds.length === 0) return new Map();
  return new Map((await latestPrices(db, orgId, skuIds)).map((r) => [r.skuId, r]));
}

/**
 * The last price paid for `skuIds` (every product when omitted; none for
 * an empty list, ORD-26).
 *
 * 2026-10-11: the last price is what a budget is made of (see
 * estimateLines), so it must not stop existing after 30 days, and it must
 * be the price of the last PURCHASE rather than of one row: a purchase
 * split between stores at different prices writes a row per store at the
 * same instant, and those are weighed by quantity. A corrected price is a
 * later row, so it replaces the mistake here even though the mistake stays
 * in the averages.
 *
 * ORD-01 (2026-11-09): rounded to cents here, once. The server's
 * estimates used the weighted price unrounded (10000.666…) while the web
 * got it from catalog.skuPriceStats rounded, so the same order was
 * estimated a cent apart.
 */
async function latestPrices(db: DB, orgId: string, skuIds?: string[]): Promise<SkuLastPrice[]> {
  if (skuIds !== undefined && skuIds.length === 0) return [];
  // Review ORD-26 (2026-11): each product's newest instant is read from
  // price_hist_sku_idx (sku_id, observed_at), one row per product, and
  // only that instant's rows are weighed. A window over every row of the
  // products took the whole purchase history: on two years of daily
  // trips, 40 products read 24,140 rows (43 ms, 1.6 ms now) and every
  // product 181,040, sorted on disk (310-530 ms, 10-16 ms now).
  const products = skuIds
    ? sql`(VALUES ${sql.join(
        [...new Set(skuIds)].map((id) => sql`(${id}::uuid)`),
        sql`, `,
      )}) AS k(sku_id)`
    : sql`(SELECT id AS sku_id FROM inventory.skus WHERE org_id = ${orgId}) AS k`;
  const latest = (await db.execute(sql`
    SELECT
      k.sku_id::text       AS sku_id,
      newest.observed_at   AS observed_at,
      ROUND(
        COALESCE(SUM(ph.unit_price * ph.qty) / NULLIF(SUM(ph.qty), 0), AVG(ph.unit_price)),
        2
      )::text AS unit_price
    FROM ${products}
    CROSS JOIN LATERAL (
      SELECT p.observed_at
      FROM inventory.price_history p
      WHERE p.org_id = ${orgId}
        AND p.sku_id = k.sku_id
        AND p.superseded_at IS NULL
      ORDER BY p.observed_at DESC
      LIMIT 1
    ) newest
    JOIN inventory.price_history ph
      ON ph.org_id = ${orgId}
     AND ph.sku_id = k.sku_id
     AND ph.observed_at = newest.observed_at
     AND ph.superseded_at IS NULL
    GROUP BY k.sku_id, newest.observed_at
  `)) as unknown as Array<{ sku_id: string; observed_at: Date | string; unit_price: string }>;
  const prices: SkuLastPrice[] = [];
  for (const r of latest) {
    if (!Number.isFinite(Number(r.unit_price))) continue;
    prices.push({
      skuId: r.sku_id,
      lastPrice: r.unit_price,
      lastObservedAt: r.observed_at instanceof Date ? r.observed_at : new Date(r.observed_at),
    });
  }
  return prices;
}

/** How each product was paid for the last time it was bought. */
export interface SkuUsualPayment {
  /** `${storeId}:${skuId}` → that store's own last purchase of it. */
  byStoreSku: Map<string, PaymentMethod>;
  /** skuId → the last purchase of it for any store. */
  bySku: Map<string, PaymentMethod>;
}

/**
 * Nothing says how an order WILL be paid: the purchaser picks cash or
 * transfer per line at the market. What can be said before that is how
 * each product was paid the last time, which is what a budget needs.
 */
export async function loadSkuUsualPayment(
  db: DB,
  orgId: string,
  skuIds: string[],
): Promise<SkuUsualPayment> {
  const out: SkuUsualPayment = { byStoreSku: new Map(), bySku: new Map() };
  if (skuIds.length === 0) return out;
  // Newest first within each (store, product); the first row of a product
  // overall is therefore its newest for any store.
  const rows = (await db.execute(sql`
    SELECT DISTINCT ON (ris.store_id, ri.sku_id)
      ris.store_id::text AS store_id,
      ri.sku_id::text    AS sku_id,
      COALESCE(ris.payment_method, ri.payment_method, 'cash') AS payment_method,
      mr.run_date::text  AS run_date,
      mr.run_index       AS run_index
    FROM read_model.market_runs_v mr
    INNER JOIN read_model.run_items_v ri
      ON ri.run_id = mr.id
    INNER JOIN read_model.run_item_stores_v ris
      ON ris.run_id = ri.run_id AND ris.sku_id = ri.sku_id
    WHERE mr.org_id = ${orgId}
      AND ri.status = 'purchased'
      AND mr.status IN ('purchasing', 'delivering', 'finished', 'amending')
      AND ri.sku_id IN (${sql.join(
        skuIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    ORDER BY ris.store_id, ri.sku_id, mr.run_date DESC, mr.run_index DESC
  `)) as unknown as Array<{
    store_id: string;
    sku_id: string;
    payment_method: string;
    run_date: string;
    run_index: number;
  }>;
  const newest = new Map<string, { runDate: string; runIndex: number }>();
  for (const r of rows) {
    const method: PaymentMethod = r.payment_method === 'transfer' ? 'transfer' : 'cash';
    out.byStoreSku.set(`${r.store_id}:${r.sku_id}`, method);
    const seen = newest.get(r.sku_id);
    if (
      !seen ||
      r.run_date > seen.runDate ||
      (r.run_date === seen.runDate && r.run_index > seen.runIndex)
    ) {
      newest.set(r.sku_id, { runDate: r.run_date, runIndex: r.run_index });
      out.bySku.set(r.sku_id, method);
    }
  }
  return out;
}

/**
 * How each (store, product) line of a plan was last paid, keyed
 * `${storeId}:${skuId}`: the store's own last purchase, else anyone's.
 * A product never bought has no entry; an estimate counts it as cash,
 * which is what a purchase is recorded as unless the purchaser says
 * otherwise.
 */
export function usualPaymentByStoreSku(
  usual: SkuUsualPayment,
  lines: Iterable<{ storeId: string; skuId: string }>,
): Record<string, PaymentMethod> {
  const out: Record<string, PaymentMethod> = {};
  for (const line of lines) {
    const key = `${line.storeId}:${line.skuId}`;
    const method = usual.byStoreSku.get(key) ?? usual.bySku.get(line.skuId);
    if (method) out[key] = method;
  }
  return out;
}

/**
 * What an order should cost, for the server's surfaces (approval cards,
 * today's batches). The rule is `estimateOrder` in @compass/contracts,
 * which the web's review sheet and approval detail run too (ORD-01), at
 * each product's last price paid: market prices move by the day, so an
 * average of the week is a price nobody paid, and it keeps a mistyped
 * price for a week after the mistake is corrected. It is also the price
 * the purchasing plan goes by.
 *
 * `cash` and `transfer` split the total by how each product was last
 * paid: the ordering store's own last purchase, else anyone's, else cash,
 * which is what a purchase is recorded as unless the purchaser says
 * otherwise. `known` and `unknown` count the lines that could and could
 * not be priced, so a screen can say the sum is partial.
 */
export function estimateLines(
  lines: Array<{ skuId: string; qty: string }>,
  stats: ReadonlyMap<string, { lastPrice: string | null }>,
  paid?: { usual: SkuUsualPayment; storeId: string },
): OrderEstimate {
  return estimateOrder(
    lines,
    (skuId) => stats.get(skuId)?.lastPrice,
    (skuId) =>
      paid?.usual.byStoreSku.get(`${paid.storeId}:${skuId}`) ??
      paid?.usual.bySku.get(skuId) ??
      'cash',
  );
}
