/**
 * Purchase and delivery, second re-audit (2026-10-31):
 *   R2-BUY-1  run.get's extras carry the session's seq, so the purchase
 *             page can send markExtraStatus's expectedSeq;
 *   R2-APR-3  an expectedSeq the order never reached (ahead, negative) is
 *             refused;
 *   RE-DLV-3  run.get says whether the caller may finish, and why not;
 *   D9        a purchaser of some stores records expenses split to their
 *             stores only;
 *   R2-DLV-1  undoing and re-buying a line in a correction keeps the
 *             store's verdict, and stock follows what it received;
 *   D3 / D4   quantity added in a correction and a price changed after
 *             receipt are labelled for history; neither touches stock
 *             beyond what the store received.
 *
 * Run with: DATABASE_URL=… bun test apps/api/src/__tests__/purchase-delivery-r2.test.ts
 */
import { afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema as s, withOrgContext } from '@compass/db';
import {
  apply as applyOrder,
  decide as decideOrder,
  emptyState as emptyOrderState,
  type OrderEvent,
} from '@compass/domain/order';
import { type RunCommand, type RunEvent } from '@compass/domain/run';
import { appendEvents, projectOrder, readStream } from '@compass/streams';
import { projectRun } from '../services/runProjection';
import { loadSkuPriceStats } from '../services/priceStats';
import { appRouter } from '../trpc/router';
import { loadSession } from '../trpc/context';
import { SHOULD_RUN } from './helpers/pg';
import { callerFor } from './helpers/ctx';
import { seedRoles, seedMember } from './helpers/fixtures';
import { planRun, runStream, seedOrder } from './helpers/streams';
import { errorOf } from './helpers/errors';
import { cleanUpAfterAll, noteOrg } from './helpers/cleanup';

cleanUpAfterAll();

type Caller = ReturnType<typeof appRouter.createCaller>;
interface Person {
  caller: Caller;
  userId: string;
  memberId: string;
}
interface Fixture {
  db: ReturnType<typeof getDb>;
  orgId: string;
  /** Store A: the scoped purchaser's store. Store B: someone else's. */
  storeA: string;
  storeB: string;
  /** Rice (store A's order), Onion (store B's order), Salt (not ordered). */
  skuIds: [string, string, string];
  /** Super admin: every permission. */
  admin: Person;
  /** Built-in purchaser bound to store A only. */
  buyerA: Person;
  /** Super admin denied run.finish at store B. */
  deniedB: Person;
}
let fix: Fixture | null = null;

const ALL_PERMS = new Set([
  'order.draft',
  'order.submit',
  'order.approve',
  'order.claim',
  'run.create',
  'run.purchase',
  'run.finish',
  'delivery.dispatch',
  'delivery.confirm',
]);

beforeAll(async () => {
  if (!SHOULD_RUN) return;
  const db = getDb(undefined, { system: 'maintenance' });
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const [org] = await db
    .insert(s.organizations)
    .values({ slug: `pdr2-${suffix}`, name: 'Purchase r2', localeDefault: 'en', timezone: 'UTC' })
    .returning();
  noteOrg(org!.id);
  const orgId = org!.id;
  const roleIds = await seedRoles(db, orgId, ['super_admin', 'purchaser']);
  const storeIds: string[] = [];
  for (const name of ['A', 'B']) {
    const [store] = await db
      .insert(s.stores)
      .values({ orgId, name: `Store ${name}`, code: `${name}-${suffix.slice(-6)}` })
      .returning();
    storeIds.push(store!.id);
  }
  const skuIds: string[] = [];
  for (const name of ['Rice', 'Onion', 'Salt']) {
    const [sku] = await db
      .insert(s.skus)
      .values({
        orgId,
        code: `${name}-${suffix.slice(-8)}`,
        names: { en: name },
        unit: 'kg',
        step: '1',
      })
      .returning();
    skuIds.push(sku!.id);
  }
  let n = 0;
  const person = async (
    slug: 'super_admin' | 'purchaser',
    stores: string[],
    scopeStoreId: string | null,
  ): Promise<Person> => {
    n += 1;
    const who = await seedMember(db, orgId, {
      name: `R2 ${n}`,
      stores,
      roles: [{ roleId: roleIds[slug]!, storeId: scopeStoreId }],
    });
    return { caller: null as unknown as Caller, userId: who.userId, memberId: who.memberId };
  };
  const withCaller = async (p: Person): Promise<Person> => {
    const session = await loadSession(db, p.userId, orgId, p.memberId);
    if (!session) throw new Error('session failed to load');
    return { ...p, caller: callerFor(session) };
  };
  const admin = await withCaller(await person('super_admin', storeIds, null));
  const buyerA = await withCaller(await person('purchaser', [storeIds[0]!], storeIds[0]!));
  const deniedRaw = await person('super_admin', storeIds, null);
  await db.insert(s.memberPermissionOverrides).values({
    memberId: deniedRaw.memberId,
    permissionKey: 'run.finish',
    effect: 'deny',
    scopeType: 'store',
    scopeId: storeIds[1]!,
  });
  const deniedB = await withCaller(deniedRaw);
  fix = {
    db,
    orgId,
    storeA: storeIds[0]!,
    storeB: storeIds[1]!,
    skuIds: skuIds as [string, string, string],
    admin,
    buyerA,
    deniedB,
  };
});

// ---------- fixtures written as domain events

const actorOf = (p: Person) => ({ userId: p.userId, memberId: p.memberId, permissions: ALL_PERMS });
const orderActorOf = (p: Person) => ({ ...actorOf(p), isClaimer: false });

/** An order of `storeId` for 2 kg of `skuId` (+ extras), carried into `runId`. */
function storeOrder(storeId: string, skuId: string, runId: string, extras = 0): Promise<string> {
  const { orgId, admin } = fix!;
  return seedOrder(orgId, orderActorOf(admin), {
    storeId,
    items: [{ skuId, qty: '2' }],
    extras,
    until: { runId },
  });
}

/** The runs seedRun made for the current test (see the afterEach). */
const seededRuns: string[] = [];

/**
 * A run with store A's order (2 kg rice, two extras) and store B's order
 * (2 kg onion), bought as ordered at 1000. `stage` says how far it goes.
 */
async function seedRun(stage: 'purchasing' | 'delivered'): Promise<{
  runId: string;
  sessionA: string;
}> {
  const { orgId, storeA, storeB, skuIds, admin } = fix!;
  const run = runStream(orgId);
  seededRuns.push(run.id);
  const sessionA = await storeOrder(storeA, skuIds[0], run.id, 2);
  const sessionB = await storeOrder(storeB, skuIds[1], run.id);
  await planRun(run, orgId, {
    by: admin,
    sessionIds: [sessionA, sessionB],
    plannedItems: [
      { skuId: skuIds[0], qty: '2' },
      { skuId: skuIds[1], qty: '2' },
    ],
  });
  const cmds: RunCommand[] = [{ type: 'StartPurchase', actor: actorOf(admin) }];
  if (stage === 'delivered') {
    cmds.push(
      ...([
        [skuIds[0], storeA],
        [skuIds[1], storeB],
      ] as const).map(
        ([skuId, storeId]): RunCommand => ({
          type: 'PurchaseItem',
          skuId,
          supplierId: null,
          unitPrice: '1000',
          actualQty: '2',
          receiptPhotoUrl: null,
          storeSplits: [{ storeId, qty: '2' }],
          paymentMethod: 'cash',
          actor: actorOf(admin),
        }),
      ),
      { type: 'StartDelivery', actor: actorOf(admin) },
      { type: 'DeliverToStore', storeId: storeA, actor: actorOf(admin) },
      { type: 'DeliverToStore', storeId: storeB, actor: actorOf(admin) },
    );
  }
  for (const cmd of cmds) await run.exec(cmd);
  return { runId: run.id, sessionA };
}

/** One run may be planned or purchasing per org: cancel it when done. */
async function retire(runId: string): Promise<void> {
  await fix!.admin.caller.run.cancel({ runId, reason: 'test done' });
}

// A test's runs still planned or purchasing are cancelled after it. The
// tests used to do it on their last line, so one that failed earlier left
// its run active, and every later seedRun failed too (review TEST1-10).
afterEach(async () => {
  for (const runId of seededRuns.splice(0)) {
    const [row] = await fix!.db
      .select({ status: s.marketRunsV.status })
      .from(s.marketRunsV)
      .where(eq(s.marketRunsV.id, runId));
    if (row?.status === 'planned' || row?.status === 'purchasing') await retire(runId);
  }
});

async function stockOf(storeId: string, skuId: string, runId: string): Promise<number> {
  const rows = await fix!.db
    .select({ delta: s.inventoryMovements.delta })
    .from(s.inventoryMovements)
    .where(
      and(
        eq(s.inventoryMovements.storeId, storeId),
        eq(s.inventoryMovements.skuId, skuId),
        eq(s.inventoryMovements.sourceId, runId),
      ),
    );
  return rows.reduce((sum, row) => sum + Number(row.delta), 0);
}

async function sessionSeq(sessionId: string): Promise<number> {
  const [row] = await fix!.db
    .select({ lastSeq: s.orderSessionsV.lastSeq })
    .from(s.orderSessionsV)
    .where(eq(s.orderSessionsV.id, sessionId));
  return row!.lastSeq;
}

describe.skipIf(!SHOULD_RUN)('purchase page (PG-gated)', () => {
  test("R2-BUY-1: run.get's extras carry the session's seq", async () => {
    const { admin, storeA } = fix!;
    const { runId, sessionA } = await seedRun('purchasing');
    const run = await admin.caller.run.get({ runId });
    const extras = run.sessionExtrasByStore[storeA] ?? [];
    expect(extras.length).toBe(2);
    const seq = await sessionSeq(sessionA);
    expect(seq).toBeGreaterThan(0);
    for (const extra of extras) expect(extra.sessionSeq).toBe(seq);
  });

  test('R2-APR-3: an expectedSeq ahead of the order or negative is refused', async () => {
    const { admin } = fix!;
    const { sessionA } = await seedRun('purchasing');
    const seen = await sessionSeq(sessionA);
    for (const expectedSeq of [seen + 50, -1]) {
      const err = await errorOf(() =>
        admin.caller.order.markExtraStatus({
          sessionId: sessionA,
          extraIndex: 0,
          status: 'bought',
          expectedSeq,
        }),
      );
      expect(err?.code).toBe('CONFLICT');
      expect(err?.message).toBe('order.errors.staleSeq');
    }
    // The seq the page read still works.
    await admin.caller.order.markExtraStatus({
      sessionId: sessionA,
      extraIndex: 0,
      status: 'bought',
      expectedSeq: seen,
    });
  });

  test('DX-BUY-2: a top-up saved as its own batch keeps the earlier price', async () => {
    const { admin, storeA, storeB, skuIds } = fix!;
    const { runId } = await seedRun('purchasing');
    await admin.caller.run.purchaseItem({
      runId,
      skuId: skuIds[0],
      supplierId: null,
      unitPrice: '80000',
      actualQty: '2',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '2' }],
      paymentMethod: 'cash',
    });
    // What the web's topUpRevision sends: the row keeps 80,000; the
    // store that only gets the extra is priced at this batch's 82,000.
    await admin.caller.run.revisePurchase({
      runId,
      skuId: skuIds[0],
      supplierId: null,
      unitPrice: '80000',
      actualQty: '4',
      receiptPhotoUrl: null,
      storeSplits: [
        { storeId: storeA, qty: '2' },
        { storeId: storeB, qty: '2', unitPrice: '82000', paymentMethod: 'transfer' },
      ],
      paymentMethod: 'cash',
      reason: 'top-up',
    });
    const run = await admin.caller.run.get({ runId });
    const item = run.items.find((it) => it.skuId === skuIds[0])!;
    expect(Number(item.unitPrice)).toBe(80000);
    expect(Number(item.purchasedQty)).toBe(4);
    // 2 × 80,000 + 2 × 82,000 = 324,000 paid, not 4 × 82,000.
    const riceSplits = run.splits.filter((sp) => sp.skuId === skuIds[0]);
    expect(
      riceSplits.reduce(
        (sum, sp) => sum + Number(sp.qty) * Number(sp.unitPrice ?? item.unitPrice),
        0,
      ),
    ).toBe(324000);
  });

  test('D9: a purchaser of store A records and removes expenses split to store A only', async () => {
    const { admin, buyerA, storeA, storeB } = fix!;
    const { runId } = await seedRun('purchasing');
    const expense = (storeSplits: Array<{ storeId: string; qty: string }>) => ({
      runId,
      expenseId: randomUUID(),
      label: 'Taxi',
      qty: storeSplits.reduce((sum, sp) => sum + Number(sp.qty), 0).toString(),
      unitPrice: '20000',
      storeSplits,
      paymentMethod: 'cash' as const,
      receiptPhotoUrl: null,
      reason: 'to the market',
    });
    const own = expense([{ storeId: storeA, qty: '1' }]);
    const added = await buyerA.caller.run.addExpense(own);
    expect(added.eventCount).toBe(1);

    const shared = expense([
      { storeId: storeA, qty: '1' },
      { storeId: storeB, qty: '1' },
    ]);
    const refused = await errorOf(() => buyerA.caller.run.addExpense(shared));
    expect(refused?.code).toBe('FORBIDDEN');
    expect(refused?.message).toBe('run.errors.expenseServesOtherStores');

    // An expense someone else split to both stores is not theirs to remove.
    await admin.caller.run.addExpense(shared);
    const removeShared = await errorOf(() =>
      buyerA.caller.run.removeExpense({ runId, expenseId: shared.expenseId, reason: 'x' }),
    );
    expect(removeShared?.message).toBe('run.errors.expenseServesOtherStores');
    const removed = await buyerA.caller.run.removeExpense({
      runId,
      expenseId: own.expenseId,
      reason: 'wrong',
    });
    expect(removed.eventCount).toBe(1);
    // Run-wide steps still need every store.
    const start = await errorOf(() => buyerA.caller.run.startDelivery({ runId }));
    expect(start?.message).toBe('run.errors.runHasOtherStores');
  });

  test("F2 (security scan): another run's expense id is refused and never removed", async () => {
    const { db, orgId, admin, buyerA, storeA, storeB } = fix!;
    // R1, already delivered, has a store-B expense E1.
    const { runId: r1 } = await seedRun('delivered');
    const e1 = randomUUID();
    await withOrgContext(db, orgId, (tx) =>
      tx.insert(s.runExpensesV).values({
        id: e1,
        runId: r1,
        orgId,
        label: 'Truck',
        qty: '1',
        unitPrice: '500000',
        storeSplitsJson: [{ storeId: storeB, qty: '1' }],
        paymentMethod: 'cash',
        reason: 'delivery',
        addedByMemberId: admin.memberId,
        addedAt: new Date(),
      }),
    );
    const e1Row = () =>
      withOrgContext(db, orgId, async (tx) => {
        const [row] = await tx
          .select({ runId: s.runExpensesV.runId, removedAt: s.runExpensesV.removedAt })
          .from(s.runExpensesV)
          .where(eq(s.runExpensesV.id, e1));
        return row;
      });

    // On the live run R2, a store-A purchaser reuses E1's id.
    const { runId: r2 } = await seedRun('purchasing');
    const err = await errorOf(() =>
      buyerA.caller.run.addExpense({
        runId: r2,
        expenseId: e1,
        label: 'Taxi',
        qty: '1',
        unitPrice: '1000',
        storeSplits: [{ storeId: storeA, qty: '1' }],
        paymentMethod: 'cash',
        receiptPhotoUrl: null,
        reason: 'x',
      }),
    );
    expect(err?.code).toBe('BAD_REQUEST');
    expect(err?.message).toBe('run.errors.expenseIdTaken');
    // Nothing was recorded on R2, so there is nothing for it to remove.
    const r2Events = await withOrgContext(db, orgId, (tx) =>
      tx
        .select({ type: s.events.type })
        .from(s.events)
        .where(eq(s.events.streamId, r2)),
    );
    expect(r2Events.some((e) => e.type === 'RunExpenseAdded')).toBe(false);
    const removeErr = await errorOf(() =>
      buyerA.caller.run.removeExpense({ runId: r2, expenseId: e1, reason: 'gone' }),
    );
    // R2's own state has no E1, so E1 serves none of buyer A's stores
    // there: the store gate refuses before anything is decided.
    expect(removeErr).toMatchObject({
      code: 'FORBIDDEN',
      message: 'run.errors.expenseServesOtherStores',
    });
    expect(await e1Row()).toEqual({ runId: r1, removedAt: null });

    // And the removal projection itself only touches its own run's row
    // (checked in a transaction that is then rolled back).
    const rolledBack = new Error('rollback');
    await withOrgContext(db, orgId, async (tx) => {
      await projectRun(tx, orgId, [
        {
          streamId: r2,
          seq: 999,
          occurredAt: new Date(),
          actorUserId: buyerA.userId,
          actorMemberId: buyerA.memberId,
          type: 'RunExpenseRemoved',
          payload: { expenseId: e1, reason: 'forged', byMemberId: buyerA.memberId },
        } as RunEvent,
      ]);
      const [row] = await tx
        .select({ removedAt: s.runExpensesV.removedAt })
        .from(s.runExpensesV)
        .where(eq(s.runExpensesV.id, e1));
      expect(row?.removedAt).toBeNull();
      throw rolledBack;
    }).catch((e) => {
      if (e !== rolledBack) throw e;
    });
  });
});

describe.skipIf(!SHOULD_RUN)('delivery and corrections (PG-gated)', () => {
  test('RE-DLV-3: run.get says who may finish', async () => {
    const { admin, buyerA, deniedB } = fix!;
    const { runId } = await seedRun('delivered');
    expect((await admin.caller.run.get({ runId })).finishBlockedReason).toBeNull();
    expect((await deniedB.caller.run.get({ runId })).finishBlockedReason).toBe(
      'run.errors.runHasOtherStores',
    );
    expect((await buyerA.caller.run.get({ runId })).finishBlockedReason).toBe(
      'run.errors.runHasOtherStores',
    );
    // Same answer as the mutation itself.
    const err = await errorOf(() => deniedB.caller.run.finish({ runId }));
    expect(err?.message).toBe('run.errors.runHasOtherStores');
  });

  test('RUNAPI-09: an order written to while the run finishes is decided again, not a 500', async () => {
    const { admin, storeA, storeB, skuIds, orgId } = fix!;
    const { runId, sessionA } = await seedRun('delivered');
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeA, skuIds: [skuIds[0]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });

    // Someone marks one of store A's extras at that moment: the event is
    // written, not yet committed, while finish archives the order.
    const app = getDb();
    let state = emptyOrderState(sessionA);
    for (const e of (await withOrgContext(app, orgId, (tx) =>
      readStream(tx, 'order', sessionA),
    )) as unknown as OrderEvent[]) {
      state = applyOrder(state, e);
    }
    const marked = decideOrder(state, {
      type: 'MarkExtraStatus',
      extraIndex: 0,
      status: 'bought',
      actor: orderActorOf(admin),
    });
    let release!: () => void;
    const released = new Promise<void>((r) => {
      release = r;
    });
    let written!: () => void;
    const wrote = new Promise<void>((r) => {
      written = r;
    });
    const holder = withOrgContext(app, orgId, async (tx) => {
      await appendEvents(tx, {
        streamType: 'order',
        streamId: sessionA,
        orgId,
        events: marked.map((e) => ({ ...e })),
      });
      await projectOrder(tx, orgId, marked);
      written();
      await released;
    });
    await wrote;

    const finishing = admin.caller.run.finish({ runId });
    // Until finish waits on the uncommitted event's sequence number.
    for (let i = 0; i < 100; i += 1) {
      const rows = (await fix!.db.execute(sql`
        SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
      `)) as unknown as Array<{ n: number }>;
      if ((rows[0]?.n ?? 0) > 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    release();
    await holder;

    // The old loop collected the sequence race and answered
    // run.errors.archiveCascadeFailed (500).
    await finishing;
    const after = await fix!.db
      .select({ status: s.orderSessionsV.status, extras: s.orderSessionsV.extrasJson })
      .from(s.orderSessionsV)
      .where(eq(s.orderSessionsV.id, sessionA));
    expect(after[0]?.status).toBe('archived');
    expect((after[0]?.extras as Array<{ status?: string }>)[0]?.status).toBe('bought');
  });

  test('RUNAPI-25: a stream read back names the member who acted', async () => {
    const { admin, orgId } = fix!;
    const { runId, sessionA } = await seedRun('delivered');
    for (const [type, id] of [
      ['run', runId],
      ['order', sessionA],
    ] as const) {
      const events = await withOrgContext(getDb(), orgId, (tx) => readStream(tx, type, id));
      const byAdmin = events.filter((e) => e.actorUserId === admin.userId);
      expect(byAdmin.length).toBeGreaterThan(0);
      for (const e of byAdmin) expect(e.actorMemberId).toBe(admin.memberId);
      for (const e of events) if (e.actorUserId === null) expect(e.actorMemberId).toBeNull();
    }
  });

  test("RUNAPI-11: a shared expense's receipt is hidden from a reader of one of its stores", async () => {
    const { admin, buyerA, storeA, storeB, skuIds, orgId } = fix!;
    const { runId } = await seedRun('delivered');
    const photo = `https://receipts.example/${runId}.jpg`;
    const porter = randomUUID();
    await fix!.db.insert(s.runExpensesV).values({
      id: porter,
      runId,
      orgId,
      label: 'Porter',
      qty: '2',
      unitPrice: '30000',
      storeSplitsJson: [
        { storeId: storeA, qty: '1' },
        { storeId: storeB, qty: '1' },
      ],
      paymentMethod: 'cash',
      receiptPhotoUrl: photo,
      reason: 'carried both orders',
      addedByMemberId: admin.memberId,
      addedAt: new Date(),
    });
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeA, skuIds: [skuIds[0]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });
    await admin.caller.run.finish({ runId });

    // The photo shows the whole 60,000, and so store B's share.
    const seenByA = (await buyerA.caller.run.historyDetail({ runId })).expenses.find(
      (e) => e.id === porter,
    );
    expect(seenByA?.storeSplits).toEqual([{ storeId: storeA, qty: '1' }]);
    expect(seenByA?.receiptPhotoUrl).toBeNull();
    // The same answer as run.get.
    const fromGet = (await buyerA.caller.run.get({ runId })).expenses?.find((e) => e.id === porter);
    expect(fromGet?.receiptPhotoUrl).toBeNull();
    // Someone who sees every store still gets it.
    const seenByAdmin = (await admin.caller.run.historyDetail({ runId })).expenses.find(
      (e) => e.id === porter,
    );
    expect(seenByAdmin?.receiptPhotoUrl).toBe(photo);
  });

  test('R2-DLV-1 + D3: re-buying in a correction keeps the verdict; added quantity is labelled', async () => {
    const { admin, storeA, storeB, skuIds, db } = fix!;
    const { runId } = await seedRun('delivered');
    // Store A received only 1 of its 2 kg of rice.
    await admin.caller.run.confirmStoreItem({
      runId,
      storeId: storeA,
      skuId: skuIds[0],
      status: 'short',
      note: 'half a bag',
      photoUrl: null,
      receivedQty: '1',
    });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });
    await admin.caller.run.finish({ runId });
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(1);

    await admin.caller.run.reopen({ runId, reason: 'fix the rice record' });
    await admin.caller.run.undoPurchase({ runId, skuId: skuIds[0], reason: 'typo' });
    await admin.caller.run.purchaseItem({
      runId,
      skuId: skuIds[0],
      supplierId: null,
      unitPrice: '1100',
      actualQty: '2',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '2' }],
      paymentMethod: 'cash',
    });
    // D3: a product new to store A, added in the correction.
    await admin.caller.run.addPurchaserItem({
      runId,
      skuId: skuIds[2],
      supplierId: null,
      unitPrice: '500',
      actualQty: '3',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '3' }],
      paymentMethod: 'cash',
      reason: 'forgot the salt',
    });
    await admin.caller.run.refinalize({ runId });

    const [rice] = await db
      .select()
      .from(s.runItemStoresV)
      .where(
        and(
          eq(s.runItemStoresV.runId, runId),
          eq(s.runItemStoresV.skuId, skuIds[0]),
          eq(s.runItemStoresV.storeId, storeA),
        ),
      );
    expect(rice!.confirmStatus).toBe('short');
    expect(Number(rice!.confirmReceivedQty)).toBe(1);
    expect(rice!.confirmNote).toBe('half a bag');
    expect(rice!.deliveredAt).toBeTruthy();
    expect(rice!.confirmedAt).toBeTruthy();
    // Stock follows what the store received, not the allocation.
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(1);
    // The added salt counts as received.
    expect(await stockOf(storeA, skuIds[2], runId)).toBe(3);

    const detail = await admin.caller.run.historyDetail({ runId });
    expect(detail.corrections).toEqual([
      { kind: 'amendAdded', skuId: skuIds[2], storeId: storeA, qty: '3' },
    ]);
  });

  test('DX-DLV-01: quantity a correction adds to a short line reaches stock', async () => {
    const { admin, storeA, storeB, skuIds } = fix!;
    const { runId } = await seedRun('delivered');
    // Store A received only 1 of its 2 kg of rice.
    await admin.caller.run.confirmStoreItem({
      runId,
      storeId: storeA,
      skuId: skuIds[0],
      status: 'short',
      note: 'one bag short',
      photoUrl: null,
      receivedQty: '1',
    });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });
    await admin.caller.run.finish({ runId });
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(1);

    // The correction gives store A 2 kg more (2 → 4).
    await admin.caller.run.reopen({ runId, reason: 'two more bags went out' });
    await admin.caller.run.revisePurchase({
      runId,
      skuId: skuIds[0],
      supplierId: null,
      unitPrice: '1000',
      actualQty: '4',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '4' }],
      paymentMethod: 'cash',
      reason: 'two more bags',
    });
    await admin.caller.run.refinalize({ runId });

    // D3: received 1 + added 2 — the shortfall stays recorded, the added
    // quantity is stock (it used to stay at 1).
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(3);
    const detail = await admin.caller.run.historyDetail({ runId });
    expect(detail.corrections).toContainEqual({
      kind: 'amendAdded',
      skuId: skuIds[0],
      storeId: storeA,
      qty: '2',
    });
    const split = detail.splits.find((sp) => sp.skuId === skuIds[0] && sp.storeId === storeA);
    expect(split).toMatchObject({ confirmStatus: 'short' });
    expect(Number(split!.confirmReceivedQty)).toBe(1);

    // A second close rewrites the same rows (no double booking).
    await admin.caller.run.reopen({ runId, reason: 'look again' });
    await admin.caller.run.refinalize({ runId });
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(3);
  });

  test('D4: a price changed after receipt changes the amount, not stock, and is kept', async () => {
    const { admin, storeA, storeB, skuIds } = fix!;
    const { runId } = await seedRun('delivered');
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeA, skuIds: [skuIds[0]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    await admin.caller.run.revisePurchase({
      runId,
      skuId: skuIds[0],
      supplierId: null,
      unitPrice: '1500',
      actualQty: '2',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '2' }],
      paymentMethod: 'transfer',
      reason: 'receipt came later',
    });
    // Quantity still stands once the store has the goods.
    const qty = await errorOf(() =>
      admin.caller.run.revisePurchase({
        runId,
        skuId: skuIds[0],
        supplierId: null,
        unitPrice: '1500',
        actualQty: '3',
        receiptPhotoUrl: null,
        storeSplits: [{ storeId: storeA, qty: '3' }],
        paymentMethod: 'transfer',
        reason: 'more',
      }),
    );
    expect(qty?.message).toBe('run.errors.cannotReviseAfterDelivery');
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });
    await admin.caller.run.finish({ runId });
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(2);
    const detail = await admin.caller.run.historyDetail({ runId });
    expect(detail.corrections).toMatchObject([
      {
        kind: 'priceAfterReceipt',
        skuId: skuIds[0],
        storeId: null,
        from: '1000',
        to: '1500',
        reason: 'receipt came later',
      },
    ]);
  });

  test('a purchase record may be changed without a reason; one given is kept', async () => {
    const { admin, storeA, storeB, skuIds, db } = fix!;
    const { runId } = await seedRun('delivered');
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeA, skuIds: [skuIds[0]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    const revise = (unitPrice: string, reason?: string) =>
      admin.caller.run.revisePurchase({
        runId,
        skuId: skuIds[0],
        supplierId: null,
        unitPrice,
        actualQty: '2',
        receiptPhotoUrl: null,
        storeSplits: [{ storeId: storeA, qty: '2' }],
        paymentMethod: 'cash',
        ...(reason === undefined ? {} : { reason }),
      });
    await revise('1200');
    await revise('1300', '   ');
    await revise('1400', '  the receipt says 1,400  ');

    // The log keeps a string for each: empty when none was given.
    const revised = await db
      .select({ payload: s.events.payload })
      .from(s.events)
      .where(and(eq(s.events.streamId, runId), eq(s.events.type, 'PurchaseRevised')))
      .orderBy(s.events.seq);
    expect(revised.map((e) => (e.payload as { reason: unknown }).reason)).toEqual([
      '',
      '',
      'the receipt says 1,400',
    ]);
    // The read model followed each of them.
    const run = await admin.caller.run.get({ runId });
    expect(Number(run.items.find((it) => it.skuId === skuIds[0])!.unitPrice)).toBe(1400);

    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });
    await admin.caller.run.finish({ runId });
    // History lists the three price changes after receipt, with what was said.
    const detail = await admin.caller.run.historyDetail({ runId });
    expect(
      detail.corrections.map((c) => (c.kind === 'priceAfterReceipt' ? [c.to, c.reason] : c.kind)),
    ).toEqual([
      ['1200', ''],
      ['1300', ''],
      ['1400', 'the receipt says 1,400'],
    ]);
    // A reason beyond the limit is still refused.
    const long = await errorOf(() => revise('1500', 'x'.repeat(501)));
    expect(long).not.toBeNull();
  });

  test('RUNAPI-07: a store taken off a line in a correction and given it back keeps its receipt', async () => {
    const { admin, storeA, storeB, skuIds, db } = fix!;
    const { runId } = await seedRun('delivered');
    // Store A received only 1 of its 2 kg of rice.
    await admin.caller.run.confirmStoreItem({
      runId,
      storeId: storeA,
      skuId: skuIds[0],
      status: 'short',
      note: 'one bag short',
      photoUrl: null,
      receivedQty: '1',
    });
    await admin.caller.run.confirmStore({ runId, storeId: storeA });
    await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
    await admin.caller.run.confirmStore({ runId, storeId: storeB });
    await admin.caller.run.finish({ runId });
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(1);

    // The correction gives the rice to store B, then back to store A.
    await admin.caller.run.reopen({ runId, reason: 'which store had the rice' });
    const riceTo = (storeId: string, reason: string) =>
      admin.caller.run.revisePurchase({
        runId,
        skuId: skuIds[0],
        supplierId: null,
        unitPrice: '1000',
        actualQty: '2',
        receiptPhotoUrl: null,
        storeSplits: [{ storeId, qty: '2' }],
        paymentMethod: 'cash',
        reason,
      });
    await riceTo(storeB, 'went to B');
    await riceTo(storeA, 'no, it was A');
    await admin.caller.run.refinalize({ runId });

    const [rice] = await db
      .select()
      .from(s.runItemStoresV)
      .where(
        and(
          eq(s.runItemStoresV.runId, runId),
          eq(s.runItemStoresV.skuId, skuIds[0]),
          eq(s.runItemStoresV.storeId, storeA),
        ),
      );
    expect(rice).toMatchObject({ confirmStatus: 'short', confirmNote: 'one bag short' });
    expect(Number(rice!.confirmReceivedQty)).toBe(1);
    expect(rice!.deliveredAt).toBeTruthy();
    expect(rice!.confirmedAt).toBeTruthy();
    // Stock still holds what store A counted (it became 2).
    expect(await stockOf(storeA, skuIds[0], runId)).toBe(1);
    expect(await stockOf(storeB, skuIds[0], runId)).toBe(0);
    expect((await admin.caller.run.historyDetail({ runId })).corrections).toEqual([]);
  });

  test("RUNAPI-08: a price corrected after the trip keeps the trip's date", async () => {
    const { admin, orgId, storeA, storeB, skuIds, db } = fix!;
    const close = async (runId: string) => {
      await admin.caller.run.markStoreItemsOk({ runId, storeId: storeA, skuIds: [skuIds[0]] });
      await admin.caller.run.confirmStore({ runId, storeId: storeA });
      await admin.caller.run.markStoreItemsOk({ runId, storeId: storeB, skuIds: [skuIds[1]] });
      await admin.caller.run.confirmStore({ runId, storeId: storeB });
      await admin.caller.run.finish({ runId });
    };
    const lastBought = async (runId: string) => {
      const rows = await db
        .select({ observedAt: s.priceHistory.observedAt })
        .from(s.priceHistory)
        .where(eq(s.priceHistory.runId, runId));
      return new Date(Math.max(...rows.map((row) => row.observedAt.getTime())));
    };
    // Rice at 1000 on one trip. While it waits in delivery, the next trip
    // buys rice at 1000 too; the first trip finishes after that.
    const { runId: earlier } = await seedRun('delivered');
    const { runId: later } = await seedRun('delivered');
    await close(earlier);
    await close(later);
    const earlierBought = await lastBought(earlier);
    expect(earlierBought.getTime()).toBeLessThan((await lastBought(later)).getTime());

    // The first trip's receipt turns up: the rice was 900.
    await admin.caller.run.reopen({ runId: earlier, reason: 'receipt found' });
    await admin.caller.run.revisePurchase({
      runId: earlier,
      skuId: skuIds[0],
      supplierId: null,
      unitPrice: '900',
      actualQty: '2',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '2' }],
      paymentMethod: 'cash',
      reason: 'receipt found',
    });
    await admin.caller.run.refinalize({ runId: earlier });

    // The last price is still the later trip's (it became 900).
    const stats = await loadSkuPriceStats(db, orgId, [skuIds[0]]);
    // Number(): #232 makes lastPrice a two-decimal string ("1000.00").
    expect(Number(stats.get(skuIds[0])?.lastPrice)).toBe(1000);
    // The corrected price is dated with the trip's last purchase.
    const observed = await db
      .select()
      .from(s.priceHistory)
      .where(and(eq(s.priceHistory.runId, earlier), eq(s.priceHistory.skuId, skuIds[0])));
    expect(
      observed
        .filter((row) => row.supersededAt === null)
        .map((row) => ({ unitPrice: row.unitPrice, observedAt: row.observedAt })),
    ).toEqual([{ unitPrice: '900.00', observedAt: earlierBought }]);
  });
});

// Review RUNAPI-29 (2026-11-12): the store commands read the actor's
// standing in the store inside the command's own transaction now. The
// store's assignment and its own overrides still decide.
describe.skipIf(!SHOULD_RUN)('store commands (PG-gated)', () => {
  test('RUNAPI-29: a store command needs an assignment there, and its overrides count', async () => {
    const { db, buyerA, deniedB, storeA, storeB, skuIds } = fix!;
    const { runId } = await seedRun('delivered');
    expect(
      await errorOf(() => buyerA.caller.run.confirmStore({ runId, storeId: storeB })),
    ).toMatchObject({
      code: 'FORBIDDEN',
      message: 'auth.errors.notAssignedToStore',
    });
    const [deny] = await db
      .insert(s.memberPermissionOverrides)
      .values({
        memberId: deniedB.memberId,
        permissionKey: 'delivery.confirm',
        effect: 'deny',
        scopeType: 'store',
        scopeId: storeB,
      })
      .returning();
    try {
      const markOk = (storeId: string, skuId: string) =>
        errorOf(() => deniedB.caller.run.markStoreItemsOk({ runId, storeId, skuIds: [skuId] }));
      expect(await markOk(storeB, skuIds[1])).toMatchObject({
        code: 'FORBIDDEN',
        message: 'run.errors.cannotConfirm',
      });
      expect(await markOk(storeA, skuIds[0])).toBeNull();
    } finally {
      await db
        .delete(s.memberPermissionOverrides)
        .where(eq(s.memberPermissionOverrides.id, deny!.id));
    }
  });

  // The recall and the hand-over resolve the store's overrides in their
  // own transaction too, though the dispatcher needs no assignment there.
  test('RUNAPI-29: recalling and handing over goods read the store override on dispatch', async () => {
    const { db, deniedB, storeA, storeB } = fix!;
    const { runId } = await seedRun('delivered');
    const [deny] = await db
      .insert(s.memberPermissionOverrides)
      .values({
        memberId: deniedB.memberId,
        permissionKey: 'delivery.dispatch',
        effect: 'deny',
        scopeType: 'store',
        scopeId: storeB,
      })
      .returning();
    try {
      const undeliver = (storeId: string) =>
        errorOf(() => deniedB.caller.run.undeliverStore({ runId, storeId, reason: 'wrong van' }));
      const deliver = (storeId: string) =>
        errorOf(() => deniedB.caller.run.deliverToStore({ runId, storeId }));
      expect(await undeliver(storeB)).toMatchObject({
        code: 'FORBIDDEN',
        message: 'run.errors.cannotDispatch',
      });
      expect(await undeliver(storeA)).toBeNull();
      // Store B already has its goods; the permission is checked first.
      expect(await deliver(storeB)).toMatchObject({
        code: 'FORBIDDEN',
        message: 'run.errors.cannotDispatch',
      });
      expect(await deliver(storeA)).toBeNull();
      const delivered = await db
        .select({ storeId: s.runItemStoresV.storeId, deliveredAt: s.runItemStoresV.deliveredAt })
        .from(s.runItemStoresV)
        .where(eq(s.runItemStoresV.runId, runId));
      expect(delivered.every((row) => row.deliveredAt !== null)).toBe(true);
    } finally {
      await db
        .delete(s.memberPermissionOverrides)
        .where(eq(s.memberPermissionOverrides.id, deny!.id));
    }
  });
});
