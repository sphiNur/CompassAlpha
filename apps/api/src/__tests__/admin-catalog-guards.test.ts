/**
 * The catalog's two guards (2026-12): a new product has a category, and
 * the unit of a product in use stands.
 *
 * Run with: DATABASE_URL=… bun test apps/api/src/__tests__/admin-catalog-guards.test.ts
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { getDb, schema as s } from '@compass/db';
import { appRouter } from '../trpc/router';
import { SHOULD_RUN } from './helpers/pg';
import { callerFor } from './helpers/ctx';
import { seedRoles, seedMember, sessionOf } from './helpers/fixtures';
import { errorOf } from './helpers/errors';
import { cleanUpAfterAll, noteOrg } from './helpers/cleanup';

cleanUpAfterAll();

let fix: {
  db: ReturnType<typeof getDb>;
  orgId: string;
  storeId: string;
  ownerMemberId: string;
  owner: ReturnType<typeof appRouter.createCaller>;
  fruit: string;
  dairy: string;
} | null = null;

beforeAll(async () => {
  if (!SHOULD_RUN) return;
  const db = getDb(undefined, { system: 'maintenance' });
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const [org] = await db
    .insert(s.organizations)
    .values({
      slug: `guards-${suffix}`,
      name: 'Catalog guards',
      localeDefault: 'en',
      timezone: 'UTC',
    })
    .returning();
  noteOrg(org!.id);
  const roleIds = await seedRoles(db, org!.id, ['super_admin']);
  const owner = await seedMember(db, org!.id, {
    name: 'Catalog guards owner',
    stores: [],
    roles: [{ roleId: roleIds.super_admin!, storeId: null }],
  });
  const [store] = await db
    .insert(s.stores)
    .values({ orgId: org!.id, name: 'A', code: `A-${suffix.slice(-6)}` })
    .returning();
  const [fruit, dairy] = await db
    .insert(s.categories)
    .values([
      { orgId: org!.id, slug: `fruit-${suffix}`, names: { en: 'Fruit' }, sortIndex: 1 },
      { orgId: org!.id, slug: `dairy-${suffix}`, names: { en: 'Dairy' }, sortIndex: 2 },
    ])
    .returning();
  fix = {
    db,
    orgId: org!.id,
    storeId: store!.id,
    ownerMemberId: owner.memberId,
    owner: callerFor(await sessionOf(org!.id, owner)),
    fruit: fruit!.id,
    dairy: dairy!.id,
  };
});

/** A product in the fixture's Fruit category, in kg. */
async function product(name: string): Promise<string> {
  const { owner, fruit } = fix!;
  const { id } = await owner.admin.skuCreate({
    categoryId: fruit,
    names: { en: name },
    unit: 'kg',
  });
  return id;
}

/** One draft per person, store and day: each order line gets its own day. */
let orderDay = 0;

/** An order line of `qty` for the product, in a new draft order. */
async function orderLine(skuId: string, qty: string): Promise<void> {
  const { db, orgId, storeId, ownerMemberId } = fix!;
  const sessionId = randomUUID();
  await db.insert(s.orderSessionsV).values({
    id: sessionId,
    orgId,
    storeId,
    initiatedByMemberId: ownerMemberId,
    orderDate: `2026-11-${String((orderDay += 1)).padStart(2, '0')}`,
    status: 'draft',
  });
  await db
    .insert(s.orderItemsV)
    .values({ sessionId, skuId, contributorMemberId: ownerMemberId, qty });
}

const listed = async (skuId: string) =>
  (await fix!.owner.admin.skuList({ includeArchived: true })).find((row) => row.id === skuId)!;

describe.skipIf(!SHOULD_RUN)('the catalog’s guards (PG-gated)', () => {
  test('a new product needs a category', async () => {
    const { owner, fruit } = fix!;
    for (const categoryId of [undefined, null]) {
      const refused = await errorOf(() =>
        owner.admin.skuCreate({ categoryId, names: { en: 'Nowhere' }, unit: 'kg' }),
      );
      expect(refused?.code).toBe('BAD_REQUEST');
      expect(refused?.message).toBe('admin.errors.categoryRequired');
    }
    const { id } = await owner.admin.skuCreate({
      categoryId: fruit,
      names: { en: 'Pear' },
      unit: 'kg',
    });
    expect((await listed(id)).categoryId).toBe(fruit);
  });

  test('a product that has a category keeps one; an older one without may still be saved', async () => {
    const { db, orgId, owner, dairy } = fix!;
    const pear = await product('Pear 2');
    const cleared = await errorOf(() => owner.admin.skuUpdate({ skuId: pear, categoryId: null }));
    expect(cleared?.message).toBe('admin.errors.categoryRequired');
    // Moving it, and edits that say nothing about the category, are fine.
    await owner.admin.skuUpdate({ skuId: pear, categoryId: dairy });
    await owner.admin.skuUpdate({ skuId: pear, names: { en: 'Pear, green' } });
    expect((await listed(pear)).categoryId).toBe(dairy);

    // A product from before the rule: no category.
    const [old] = await db
      .insert(s.skus)
      .values({ orgId, names: { en: 'Old salt' }, unit: 'kg', step: '1' })
      .returning();
    await owner.admin.skuUpdate({ skuId: old!.id, categoryId: null, names: { en: 'Salt' } });
    expect((await listed(old!.id)).categoryId).toBeNull();
    await owner.admin.skuUpdate({ skuId: old!.id, categoryId: dairy });
    expect((await listed(old!.id)).categoryId).toBe(dairy);
  });

  test('the unit of a product nobody has used may change', async () => {
    const { owner } = fix!;
    const skuId = await product('Plum');
    // A line set back to 0 in a draft is not a use.
    await orderLine(skuId, '0');
    expect((await listed(skuId)).inUse).toBe(false);
    await owner.admin.skuUpdate({ skuId, unit: 'box' });
    expect((await listed(skuId)).unit).toBe('box');
  });

  test('an ordered product keeps its unit; its other fields still change', async () => {
    const { owner } = fix!;
    const skuId = await product('Apple');
    await orderLine(skuId, '2');
    expect((await listed(skuId)).inUse).toBe(true);
    const refused = await errorOf(() => owner.admin.skuUpdate({ skuId, unit: 'box' }));
    expect(refused?.code).toBe('PRECONDITION_FAILED');
    expect(refused?.message).toBe('admin.errors.unitInUse');
    // The same unit sent again is no change.
    await owner.admin.skuUpdate({ skuId, unit: 'kg', names: { en: 'Apple, red' }, step: '0.5' });
    const row = await listed(skuId);
    expect(row.unit).toBe('kg');
    expect(Number(row.step)).toBe(0.5);
  });

  test('a recipe ingredient and a stock record fix the unit too', async () => {
    const { db, orgId, storeId, owner } = fix!;
    const inRecipe = await product('Rice');
    await owner.dishes.save({
      code: `D-${randomUUID().slice(0, 6)}`,
      names: { en: 'Pilaf' },
      unitPrice: '35000',
      ingredients: [{ skuId: inRecipe, qtyPerServing: '0.1' }],
    });
    const inStock = await product('Oil');
    await db
      .insert(s.inventoryMovements)
      .values({ orgId, storeId, skuId: inStock, delta: '3', reason: 'stocktake' });
    for (const skuId of [inRecipe, inStock]) {
      expect((await listed(skuId)).inUse).toBe(true);
      const refused = await errorOf(() => owner.admin.skuUpdate({ skuId, unit: 'pcs' }));
      expect(refused?.message).toBe('admin.errors.unitInUse');
    }
  });
});
