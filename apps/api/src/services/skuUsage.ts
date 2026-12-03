/**
 * Which products already have quantities recorded in their unit.
 *
 * A product's unit is what every quantity of it is counted in: an order
 * line of "2", a purchase of "4", a recipe's "0.1 per serving", a stock
 * count. None of those rows carries the unit; they read it from the
 * product. Changing the unit of a product in use therefore re-reads all of
 * them (2 kg ordered last month becomes 2 boxes), and nothing in the
 * database stops it. The catalog refuses the change (admin.skuUpdate) and
 * the editor shows the unit as fixed (admin.skuList's `inUse`).
 *
 * In use: an order line with a quantity, a line of a purchase run, an
 * ingredient of a dish, or a stock movement. A draft line set back to 0
 * does not count, so trying a product out in a draft does not fix its
 * unit.
 */
import { and, gt, inArray, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { schema as s, type DB } from '@compass/db';

/**
 * The ids, among `skuIds` (all of the organisation's when left out), of
 * the products in use. Runs inside the organisation's transaction, so
 * row-level security keeps it to this organisation's rows.
 */
export async function skuIdsInUse(tx: DB, skuIds?: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (skuIds && skuIds.length === 0) return out;
  const only = (col: AnyPgColumn): SQL | undefined =>
    skuIds ? inArray(col, [...skuIds]) : undefined;
  const add = (rows: Array<{ skuId: string }>) => {
    for (const row of rows) out.add(row.skuId);
  };
  add(
    await tx
      .selectDistinct({ skuId: s.orderItemsV.skuId })
      .from(s.orderItemsV)
      .where(and(gt(s.orderItemsV.qty, '0'), only(s.orderItemsV.skuId))),
  );
  add(
    await tx
      .selectDistinct({ skuId: s.runItemsV.skuId })
      .from(s.runItemsV)
      .where(only(s.runItemsV.skuId)),
  );
  add(
    await tx
      .selectDistinct({ skuId: s.dishIngredients.skuId })
      .from(s.dishIngredients)
      .where(only(s.dishIngredients.skuId)),
  );
  add(
    await tx
      .selectDistinct({ skuId: s.inventoryMovements.skuId })
      .from(s.inventoryMovements)
      .where(only(s.inventoryMovements.skuId)),
  );
  return out;
}
