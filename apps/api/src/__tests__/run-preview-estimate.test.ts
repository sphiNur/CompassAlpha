/**
 * What a new run should cost before anyone is at the market
 * (run.previewCreatable): each product at its last price, split into cash
 * and transfer by how it was last paid, and withheld from a planner who
 * may not see prices.
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { getDb, schema as s } from '@compass/db';
import { todayInTz } from '@compass/domain';
import { type ActorCtx } from '@compass/domain/run';
import { ALL_PERMISSION_KEYS } from '@compass/db/seed-data';
import { appRouter } from '../trpc/router';
import { loadSession } from '../trpc/context';
import { SHOULD_RUN } from './helpers/pg';
import { freshTgId } from './helpers/telegram';
import { callerFor } from './helpers/ctx';
import { seedRoles } from './helpers/fixtures';
import { runStream } from './helpers/streams';
import { cleanUpAfterAll, noteOrg, noteUser } from './helpers/cleanup';

cleanUpAfterAll();

type Caller = ReturnType<typeof appRouter.createCaller>;
let fix: {
  owner: Caller;
  planner: Caller;
  storeA: string;
  storeB: string;
  sku: Record<'apple' | 'oil' | 'rice' | 'salt', string>;
  /** A run planned from today's orders. */
  planRun: () => Promise<string>;
} | null = null;

const RUN_DATE = '2026-10-20';

beforeAll(async () => {
  if (!SHOULD_RUN) return;
  const db = getDb(undefined, { system: 'maintenance' });
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const tag = suffix.slice(-6);
  const [org] = await db
    .insert(s.organizations)
    .values({
      slug: `plan-cost-${suffix}`,
      name: 'Plan cost',
      localeDefault: 'en',
      timezone: 'UTC',
    })
    .returning();
  noteOrg(org!.id);
  const orgId = org!.id;
  const roleIds = await seedRoles(db, orgId, ['super_admin']);
  const [plannerRole] = await db
    .insert(s.roles)
    .values({ orgId, slug: 'planner', name: 'Planner', rank: 35, isBuiltIn: false })
    .returning();
  await db
    .insert(s.rolePermissions)
    .values({ roleId: plannerRole!.id, permissionKey: 'run.create' });

  const [a] = await db
    .insert(s.stores)
    .values({ orgId, name: 'A', code: `A-${tag}` })
    .returning();
  const [b] = await db
    .insert(s.stores)
    .values({ orgId, name: 'B', code: `B-${tag}` })
    .returning();
  const storeA = a!.id;
  const storeB = b!.id;
  const sku = {} as Record<'apple' | 'oil' | 'rice' | 'salt', string>;
  for (const name of ['apple', 'oil', 'rice', 'salt'] as const) {
    const [row] = await db
      .insert(s.skus)
      .values({ orgId, code: `${name}-${tag}`, names: { en: name }, unit: 'kg', step: '0.5' })
      .returning();
    sku[name] = row!.id;
  }
  // Rice was never bought; its stall quotes a price.
  const [stall] = await db.insert(s.suppliers).values({ orgId, name: 'Stall 1' }).returning();
  await db.insert(s.skuSupplierLinks).values({
    skuId: sku.rice,
    supplierId: stall!.id,
    defaultPrice: '8000',
    isPreferred: true,
  });

  // A role held everywhere (no stores), or at each of `storeIds`.
  const person = async (roleId: string, storeIds: string[] = []) => {
    const [u] = await db
      .insert(s.users)
      .values({ displayName: `Plan cost ${roleId.slice(0, 4)}`, tgUserId: freshTgId() })
      .returning();
    noteUser(u!.id);
    const [m] = await db
      .insert(s.members)
      .values({ orgId, userId: u!.id, status: 'active' })
      .returning();
    for (const storeId of storeIds) {
      await db
        .insert(s.memberStoreAssignments)
        .values({ memberId: m!.id, storeId, assignedBy: u!.id });
      await db
        .insert(s.memberRoleBindings)
        .values({ memberId: m!.id, roleId, scopeType: 'store', scopeId: storeId });
    }
    if (storeIds.length === 0) {
      await db
        .insert(s.memberRoleBindings)
        .values({ memberId: m!.id, roleId, scopeType: 'global', scopeId: null });
    }
    const session = await loadSession(db, u!.id, orgId, m!.id);
    if (!session) throw new Error('session failed to load');
    return { caller: callerFor(session), userId: u!.id, memberId: m!.id };
  };
  const owner = await person(roleIds.super_admin!);
  const planner = await person(plannerRole!.id, [storeA, storeB]);

  // One finished run: apples for both stores in cash, oil for A by transfer.
  const actor: ActorCtx = {
    userId: owner.userId,
    memberId: owner.memberId,
    permissions: new Set(ALL_PERMISSION_KEYS),
  };
  const runId = randomUUID();
  const past = [randomUUID(), randomUUID()];
  for (const [i, storeId] of [storeA, storeB].entries()) {
    await db.insert(s.orderSessionsV).values({
      id: past[i]!,
      orgId,
      storeId,
      initiatedByMemberId: owner.memberId,
      orderDate: RUN_DATE,
      status: 'archived',
      runId,
    });
  }
  const run = runStream(orgId, runId);
  await run.exec({
    type: 'PlanRun',
    orgId,
    runDate: RUN_DATE,
    today: RUN_DATE,
    runIndex: 0,
    sessionIds: past,
    plannedItems: [
      { skuId: sku.apple, qty: '4' },
      { skuId: sku.oil, qty: '1' },
    ],
    actor,
  });
  await run.exec({ type: 'StartPurchase', actor });
  await run.exec({
    type: 'PurchaseItem',
    skuId: sku.apple,
    supplierId: null,
    unitPrice: '12000',
    actualQty: '4',
    receiptPhotoUrl: null,
    storeSplits: [
      { storeId: storeA, qty: '2' },
      { storeId: storeB, qty: '2' },
    ],
    paymentMethod: 'cash',
    actor,
  });
  await run.exec({
    type: 'PurchaseItem',
    skuId: sku.oil,
    supplierId: null,
    unitPrice: '50000',
    actualQty: '1',
    receiptPhotoUrl: null,
    storeSplits: [{ storeId: storeA, qty: '1' }],
    paymentMethod: 'transfer',
    actor,
  });
  await run.exec({ type: 'StartDelivery', actor });
  for (const storeId of [storeA, storeB]) {
    await run.exec({ type: 'DeliverToStore', storeId, actor });
    for (const skuId of storeId === storeA ? [sku.apple, sku.oil] : [sku.apple]) {
      await run.exec({
        type: 'ConfirmStoreItem',
        storeId,
        skuId,
        status: 'ok',
        note: null,
        photoUrl: null,
        actor,
      });
    }
    await run.exec({ type: 'ConfirmStore', storeId, actor });
  }
  await run.exec({ type: 'FinishRun', actor });

  // Today's approved orders, waiting for a run.
  const today = todayInTz('UTC');
  const orders: Array<[string, Array<[string, string]>]> = [
    [
      storeA,
      [
        [sku.apple, '2'],
        [sku.oil, '1'],
        [sku.salt, '1'],
      ],
    ],
    [
      storeB,
      [
        [sku.apple, '1.5'],
        [sku.oil, '2'],
        [sku.rice, '3'],
      ],
    ],
  ];
  const todaySessionIds: string[] = [];
  for (const [storeId, lines] of orders) {
    const sessionId = randomUUID();
    todaySessionIds.push(sessionId);
    await db.insert(s.orderSessionsV).values({
      id: sessionId,
      orgId,
      storeId,
      initiatedByMemberId: owner.memberId,
      orderDate: today,
      status: 'approved',
    });
    await db.insert(s.orderItemsV).values(
      lines.map(([skuId, qty]) => ({
        sessionId,
        skuId,
        contributorMemberId: owner.memberId,
        qty,
      })),
    );
  }

  const planRun = async () => {
    const id = randomUUID();
    await runStream(orgId, id).exec({
      type: 'PlanRun',
      orgId,
      runDate: today,
      today,
      runIndex: 0,
      sessionIds: todaySessionIds,
      plannedItems: [
        { skuId: sku.apple, qty: '3.5' },
        { skuId: sku.oil, qty: '3' },
        { skuId: sku.rice, qty: '3' },
        { skuId: sku.salt, qty: '1' },
      ],
      actor,
    });
    return id;
  };

  fix = { owner: owner.caller, planner: planner.caller, storeA, storeB, sku, planRun };
});

describe.skipIf(!SHOULD_RUN)('run.previewCreatable: what the plan should cost', () => {
  test('cash and transfer by how each product was last paid; a product without a price is counted, not priced', async () => {
    const { owner, storeA, storeB, sku } = fix!;
    const plan = await owner.run.previewCreatable({});

    // Apples: cash for both stores. Oil: A paid by transfer; B never
    // bought it and goes by the last purchase for any store. Rice has a
    // stall price and no purchase: cash. Salt has no price at all.
    expect(plan.usualPaymentByStoreSku).toEqual({
      [`${storeA}:${sku.apple}`]: 'cash',
      [`${storeB}:${sku.apple}`]: 'cash',
      [`${storeA}:${sku.oil}`]: 'transfer',
      [`${storeB}:${sku.oil}`]: 'transfer',
    });
    // Cash: 2 × 12,000 + 1.5 × 12,000 + 3 × 8,000. Transfer: 3 × 50,000.
    expect(plan.estimate).toEqual({
      cash: '66000.00',
      transfer: '150000.00',
      total: '216000.00',
      unpricedProducts: 1,
    });
    const budget = (storeId: string) => plan.perStoreBudgets.find((x) => x.storeId === storeId);
    expect(budget(storeA)).toMatchObject({
      estimatedTotal: '74000.00',
      estimatedCash: '24000.00',
      estimatedTransfer: '50000.00',
      unknownPriceCount: 1,
    });
    expect(budget(storeB)).toMatchObject({
      estimatedTotal: '142000.00',
      estimatedCash: '42000.00',
      estimatedTransfer: '100000.00',
      unknownPriceCount: 0,
    });
  });

  test('a planner who may not see prices gets neither number', async () => {
    const { planner, sku } = fix!;
    const plan = await planner.run.previewCreatable({});
    expect(plan.plannedItems.find((item) => item.skuId === sku.apple)?.qty).toBe('3.5');
    expect(plan.estimate).toBeNull();
    expect(plan.usualPaymentByStoreSku).toEqual({});
    expect(plan.perStoreBudgets).toEqual([]);
    expect(plan.lastPurchasePriceBySku).toEqual({});
  });

  test('the planned run carries the same split, and says when amounts are withheld', async () => {
    const { owner, planner, storeA, storeB, sku, planRun } = fix!;
    const runId = await planRun();
    const run = await owner.run.get({ runId });
    expect(run.status).toBe('planned');
    expect(run.pricesWithheld).toBe(false);
    expect(run.usualPaymentByStoreSku).toEqual({
      [`${storeA}:${sku.apple}`]: 'cash',
      [`${storeB}:${sku.apple}`]: 'cash',
      [`${storeA}:${sku.oil}`]: 'transfer',
      [`${storeB}:${sku.oil}`]: 'transfer',
    });
    expect(run.lastPriceBySku[sku.oil]).toBe('50000.00');

    const hidden = await planner.run.get({ runId });
    expect(hidden.pricesWithheld).toBe(true);
    expect(hidden.lastPriceBySku).toEqual({});
  });
});
