/**
 * Bought more than was ordered.
 *
 * A bought row showed the bought quantity alone, so nobody saw that 5 kg
 * ordered had become 10.3 kg: not the purchaser at the stall, not whoever
 * closed the run, not the store. Nothing is refused here: the row and the
 * finish confirmation show it.
 *
 * A row counts when the bought quantity is more than OVERBUY_PERCENT over
 * the ordered one and, where the amount is known, the part over the order
 * costs at least the currency's OVERBUY_MIN_EXTRA. Weighed goods are
 * rarely bought to the gram; the second condition keeps 5.2 kg of
 * something cheap out of the list. Pure; tests in
 * __tests__/overbuy.test.ts.
 */
import { centsToMoney, toCents } from '@compass/contracts/money';
import { qtyMilliOrZero } from '@compass/contracts/quantity';
import type { ActiveRun } from '../types';
import { settleItemLine } from './settlement';

/** Bought more than this far over the order. */
export const OVERBUY_PERCENT = 10;

/**
 * The least the part over the order costs before the row counts, in the
 * currency's own units. A currency without an entry is judged by the
 * quantity alone.
 */
export const OVERBUY_MIN_EXTRA: Readonly<Record<string, number>> = { UZS: 50_000 };

export interface Overbuy {
  /** Bought minus ordered, in thousandths. */
  extraMilli: bigint;
  /** What the part over the order cost; null when the amount is not known. */
  extraAmount: number | null;
}

type OverbuyItem = {
  status: string;
  plannedQty: string | number | null | undefined;
  purchasedQty?: string | number | null;
  /**
   * The purchaser added the row during the run: no store ordered it. Its
   * `plannedQty` is the quantity first bought (domain: PurchaserItemAdded),
   * not an order, so a later change to the bought quantity is not "over"
   * anything. A store's later order for the product clears the flag and
   * sets the ordered quantity (domain: the top-up of an added row).
   */
  addedByPurchaser?: boolean | null;
};

/** What the stores ordered of the row, in thousandths; 0 for a row nobody ordered. */
function orderedMilli(item: OverbuyItem): bigint {
  return item.addedByPurchaser ? 0n : qtyMilliOrZero(item.plannedQty);
}

/**
 * `lineAmount` is what the whole line cost, or null when the reader may
 * not see amounts or the line has no price.
 */
export function overbuyOf(
  item: OverbuyItem,
  lineAmount: number | null,
  currency: string,
): Overbuy | null {
  if (item.status !== 'purchased') return null;
  const planned = orderedMilli(item);
  const bought = qtyMilliOrZero(item.purchasedQty);
  // A row the purchaser added has no order to be over: it is listed as added.
  if (planned <= 0n || bought <= 0n) return null;
  if (bought * 100n <= planned * BigInt(100 + OVERBUY_PERCENT)) return null;
  const extraMilli = bought - planned;
  if (lineAmount === null || !Number.isFinite(lineAmount)) return { extraMilli, extraAmount: null };
  // The line's share for the part over the order, in whole cents, half up.
  const extraCents = (toCents(lineAmount) * extraMilli * 2n + bought) / (bought * 2n);
  const extraAmount = Number(centsToMoney(extraCents));
  const floor = OVERBUY_MIN_EXTRA[currency];
  if (floor !== undefined && extraAmount < floor) return null;
  return { extraMilli, extraAmount };
}

/** The bought quantity differs from the ordered one, either way. */
export function boughtDiffers(item: OverbuyItem): boolean {
  if (item.status !== 'purchased') return false;
  const planned = orderedMilli(item);
  return planned > 0n && qtyMilliOrZero(item.purchasedQty) !== planned;
}

export interface OverboughtLine extends Overbuy {
  skuId: string;
  plannedQty: string;
  purchasedQty: string;
}

/**
 * The run's rows bought over their order, the most expensive first; rows
 * without an amount after those, by how much they are over.
 */
export function overboughtLines(
  run: Pick<ActiveRun, 'items' | 'splits'> | undefined,
  currency: string,
): OverboughtLine[] {
  const lines: OverboughtLine[] = [];
  for (const item of run?.items ?? []) {
    if (item.status !== 'purchased' || !item.purchasedQty) continue;
    const amount = item.unitPrice
      ? settleItemLine(
          item,
          (run?.splits ?? []).filter((sp) => sp.skuId === item.skuId),
        ).line
      : null;
    const over = overbuyOf(item, amount, currency);
    if (!over) continue;
    lines.push({
      ...over,
      skuId: item.skuId,
      plannedQty: item.plannedQty,
      purchasedQty: item.purchasedQty,
    });
  }
  return lines.sort(
    (a, b) =>
      (b.extraAmount ?? -1) - (a.extraAmount ?? -1) ||
      Number(b.extraMilli - a.extraMilli) ||
      a.skuId.localeCompare(b.skuId),
  );
}
