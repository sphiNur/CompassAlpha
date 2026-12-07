/**
 * `home.today` (roadmap P2-05): what waits for each kind of person, in
 * the stores where the permission behind it holds for them, and the
 * amounts only where they may see prices.
 *
 * One organisation of its own, so each list is asserted whole. The tests
 * build on each other, in order.
 *
 * Run with: DATABASE_URL=… bun test apps/api/src/__tests__/home-today.test.ts
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { getDb, schema as s } from '@compass/db';
import { todayInTz } from '@compass/domain';
import type { Todo } from '@compass/contracts/home';
import { type RunCommand } from '@compass/domain/run';
import { appRouter } from '../trpc/router';
import { SHOULD_RUN } from './helpers/pg';
import { callerFor } from './helpers/ctx';
import { seedRoles, seedMember, sessionOf } from './helpers/fixtures';
import { orderStream, planRun, runStream, seedOrder } from './helpers/streams';
import { cleanUpAfterAll, noteOrg } from './helpers/cleanup';
import { middayZone } from './helpers/zone';

cleanUpAfterAll();

/** Where it is midday: "today" does not change while the file runs. */
const TZ = middayZone(new Date());

type Caller = ReturnType<typeof appRouter.createCaller>;
interface Person {
  caller: Caller;
  userId: string;
  memberId: string;
}
type Who =
  | 'lead'
  | 'admin'
  | 'manager'
  | 'managerNoPrices'
  | 'twoStores'
  | 'staff'
  | 'cashier'
  | 'buyerB'
  | 'buyerAB';
interface Fixture {
  db: ReturnType<typeof getDb>;
  orgId: string;
  storeA: string;
  storeB: string;
  rice: string;
  onion: string;
  supplierId: string;
  people: Record<Who, Person>;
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
    .values({ slug: `today-${suffix}`, name: 'Home today', localeDefault: 'en', timezone: TZ })
    .returning();
  noteOrg(org!.id);
  const orgId = org!.id;
  const role = await seedRoles(db, orgId, [
    'super_admin',
    'manager',
    'staff',
    'purchaser',
    'cashier',
  ]);
  const stores: string[] = [];
  for (const name of ['A', 'B']) {
    const [store] = await db
      .insert(s.stores)
      .values({ orgId, name: `Store ${name}`, code: `${name}-${suffix.slice(-6)}` })
      .returning();
    stores.push(store!.id);
  }
  const [storeA, storeB] = stores as [string, string];
  const skus: string[] = [];
  for (const name of ['Rice', 'Onion']) {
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
    skus.push(sku!.id);
  }
  const [supplier] = await db.insert(s.suppliers).values({ orgId, name: 'Stall 7' }).returning();

  let n = 0;
  const person = async (
    assigned: string[],
    roles: Array<{ slug: string; storeId: string | null }>,
    noPricesAt?: string,
  ): Promise<Person> => {
    n += 1;
    const who = await seedMember(db, orgId, {
      name: `Today ${n}`,
      stores: assigned,
      roles: roles.map((r) => ({ roleId: role[r.slug]!, storeId: r.storeId })),
    });
    if (noPricesAt) {
      await db.insert(s.memberPermissionOverrides).values({
        memberId: who.memberId,
        permissionKey: 'prices.view',
        effect: 'deny',
        scopeType: 'store',
        scopeId: noPricesAt,
      });
    }
    const caller = callerFor(await sessionOf(orgId, who));
    return { caller, userId: who.userId, memberId: who.memberId };
  };
  fix = {
    db,
    orgId,
    storeA,
    storeB,
    rice: skus[0]!,
    onion: skus[1]!,
    supplierId: supplier!.id,
    people: {
      // Runs the organisation, belongs to no store.
      lead: await person([], [{ slug: 'super_admin', storeId: null }]),
      // The same, and works in both stores.
      admin: await person(stores, [{ slug: 'super_admin', storeId: null }]),
      manager: await person([storeA], [{ slug: 'manager', storeId: storeA }]),
      managerNoPrices: await person([storeA], [{ slug: 'manager', storeId: storeA }], storeA),
      // Manages both stores, sees prices in A only.
      twoStores: await person(
        stores,
        [
          { slug: 'manager', storeId: storeA },
          { slug: 'manager', storeId: storeB },
        ],
        storeB,
      ),
      staff: await person([storeA], [{ slug: 'staff', storeId: storeA }]),
      cashier: await person([storeA], [{ slug: 'cashier', storeId: storeA }]),
      buyerB: await person([storeB], [{ slug: 'purchaser', storeId: storeB }]),
      // Buys for both stores, sees prices in B only.
      buyerAB: await person(
        stores,
        [
          { slug: 'purchaser', storeId: storeA },
          { slug: 'purchaser', storeId: storeB },
        ],
        storeA,
      ),
    },
  };
});

const actorOf = (p: Person) => ({ userId: p.userId, memberId: p.memberId, permissions: ALL_PERMS });

/** An order of `storeId` for `items` kg, taken as far as `until`. */
function order(
  storeId: string,
  items: Array<[skuId: string, qty: string]>,
  until: 'submitted' | 'approved' | { runId: string },
): Promise<string> {
  const { orgId, people } = fix!;
  return seedOrder(
    orgId,
    { ...actorOf(people.admin), isClaimer: false },
    { storeId, items: items.map(([skuId, qty]) => ({ skuId, qty })), until },
  );
}

/** One more order of the same store and day as `sessionId`, by another person. */
async function sameDayOrder(sessionId: string, by: Person, items: Array<[string, string]>) {
  const { db, orgId } = fix!;
  const [first] = await db
    .select({ storeId: s.orderSessionsV.storeId, orderDate: s.orderSessionsV.orderDate })
    .from(s.orderSessionsV)
    .where(eq(s.orderSessionsV.id, sessionId));
  const actor = { ...actorOf(by), isClaimer: false };
  const next = orderStream(orgId);
  await next.exec({
    type: 'StartDraft',
    orgId,
    storeId: first!.storeId,
    orderDate: first!.orderDate,
    actor,
  });
  for (const [skuId, qty] of items) {
    await next.exec({
      type: 'AdjustItem',
      skuId,
      qty,
      sku: { id: skuId, step: '1', unit: 'kg', isArchived: false },
      actor,
    });
  }
  await next.exec({ type: 'Submit', actor });
}

const todosOf = async (who: Who): Promise<Todo[]> =>
  (await fix!.people[who].caller.home.today()).todos;
const kindsOf = async (who: Who) => (await todosOf(who)).map((t) => t.kind);
const only = <K extends Todo['kind']>(todos: Todo[], kind: K) =>
  todos.filter((t): t is Extract<Todo, { kind: K }> => t.kind === kind);
/** Every amount in an answer, wherever it is. */
function amounts(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(amounts);
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, v]) => (key === 'estimate' ? [v] : amounts(v)));
  }
  return [];
}
const EVERYONE: Who[] = [
  'lead',
  'admin',
  'manager',
  'managerNoPrices',
  'twoStores',
  'staff',
  'cashier',
  'buyerB',
  'buyerAB',
];

describe.skipIf(!SHOULD_RUN)('home.today (PG-gated)', () => {
  let runId = '';
  let writeRun: (cmd: RunCommand) => Promise<void> = async () => {};

  test('with nothing going on, only the close of the day waits, for the people of the store', async () => {
    const { storeA, storeB } = fix!;
    const today = todayInTz(TZ);
    const closeA = { kind: 'dayclose', storeId: storeA, storeName: 'Store A', date: today };
    const closeB = { kind: 'dayclose', storeId: storeB, storeName: 'Store B', date: today };
    expect<unknown>(await todosOf('manager')).toEqual([closeA]);
    expect<unknown>(await todosOf('cashier')).toEqual([closeA]);
    expect<unknown>(await todosOf('twoStores')).toEqual([closeA, closeB]);
    expect<unknown>(await todosOf('admin')).toEqual([closeA, closeB]);
    // Holds the permission everywhere, belongs to no store: not on their list.
    expect<unknown>(await todosOf('lead')).toEqual([]);
    expect<unknown>(await todosOf('staff')).toEqual([]);
    expect<unknown>(await todosOf('buyerB')).toEqual([]);
    const answer = await fix!.people.staff.caller.home.today();
    expect(Number.isNaN(Date.parse(answer.at))).toBe(false);
  });

  test('a filed close is gone from the list', async () => {
    const { db, orgId, storeA, storeB } = fix!;
    await db
      .insert(s.storeDailySettlements)
      .values({ orgId, storeId: storeA, settlementDate: todayInTz(TZ) });
    expect<unknown>(await todosOf('manager')).toEqual([]);
    expect<unknown>(await todosOf('cashier')).toEqual([]);
    expect<unknown>(only(await todosOf('admin'), 'dayclose').map((t) => t.storeId)).toEqual([
      storeB,
    ]);
    await db
      .insert(s.storeDailySettlements)
      .values({ orgId, storeId: storeB, settlementDate: todayInTz(TZ) });
    for (const who of EVERYONE) expect<unknown>(await todosOf(who)).toEqual([]);
  });

  test('goods handed to a store wait for the people of that store; the purchase for the one who holds it', async () => {
    const { orgId, storeA, rice, onion, supplierId, people } = fix!;
    const run = runStream(orgId);
    runId = run.id;
    const sessionA = await order(
      storeA,
      [
        [rice, '2'],
        [onion, '2'],
      ],
      { runId },
    );
    await planRun(run, orgId, {
      by: people.admin,
      sessionIds: [sessionA],
      plannedItems: [
        { skuId: rice, qty: '2' },
        { skuId: onion, qty: '2' },
      ],
    });
    writeRun = async (cmd) => {
      await run.exec(cmd);
    };
    const admin = actorOf(people.admin);
    // Planned, held by nobody yet: anyone who buys may go on with it.
    expect<unknown>(only(await todosOf('buyerB'), 'purchase')).toEqual([
      { kind: 'purchase', runId, runDate: expect.any(String), status: 'planned' },
    ]);
    expect(await kindsOf('manager')).toEqual([]);

    await writeRun({ type: 'StartPurchase', actor: admin });
    await writeRun({ type: 'ClaimRun', actor: admin });
    await writeRun({
      type: 'PurchaseItem',
      skuId: rice,
      supplierId,
      unitPrice: '1000',
      actualQty: '2',
      receiptPhotoUrl: null,
      storeSplits: [{ storeId: storeA, qty: '2' }],
      paymentMethod: 'cash',
      actor: admin,
    });
    await writeRun({ type: 'MarkUnavailable', skuId: onion, note: 'none', actor: admin });
    expect<unknown>(only(await todosOf('admin'), 'purchase').map((t) => t.status)).toEqual([
      'purchasing',
    ]);
    // Another buyer does not have it on their list while the admin holds it.
    expect(await kindsOf('buyerB')).toEqual([]);
    expect(await kindsOf('lead')).toEqual([]);

    await writeRun({ type: 'StartDelivery', actor: admin });
    await writeRun({ type: 'DeliverToStore', storeId: storeA, actor: admin });
    const arrival = {
      kind: 'receive',
      storeId: storeA,
      storeName: 'Store A',
      runId,
      runDate: expect.any(String),
      lines: expect.any(Number),
    };
    for (const who of ['staff', 'manager', 'managerNoPrices', 'twoStores'] as const) {
      expect<unknown>(await todosOf(who)).toEqual([arrival]);
    }
    expect<unknown>((await todosOf('staff'))[0]).toMatchObject({ lines: 1 });
    expect(await kindsOf('admin')).toEqual(['receive', 'purchase']);
    // Not of that store, or receives nothing.
    expect(await kindsOf('lead')).toEqual([]);
    expect(await kindsOf('cashier')).toEqual([]);
    expect(await kindsOf('buyerB')).toEqual([]);
  });

  test('received goods are gone from the list', async () => {
    const { storeA, rice, people } = fix!;
    await people.staff.caller.run.markStoreItemsOk({ runId, storeId: storeA, skuIds: [rice] });
    await people.staff.caller.run.confirmStore({ runId, storeId: storeA });
    expect<unknown>(await todosOf('staff')).toEqual([]);
    expect<unknown>(await todosOf('manager')).toEqual([]);
    expect(await kindsOf('admin')).toEqual(['purchase']);
  });

  test('orders to review: one per store and day, for those who review there, priced where they see prices', async () => {
    const { storeA, storeB, rice, onion, people } = fix!;
    const first = await order(
      storeA,
      [
        [rice, '2'],
        [onion, '3'],
      ],
      'submitted',
    );
    // A second person of the store orders rice too, for the same day.
    await sameDayOrder(first, people.staff, [[rice, '1']]);
    await order(storeB, [[rice, '4']], 'submitted');

    // Rice was last bought at 1000; onion never, so it adds nothing.
    // Two orders, two different products.
    const day = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);
    const a = {
      kind: 'approve',
      storeId: storeA,
      storeName: 'Store A',
      date: day,
      orders: 2,
      lines: 2,
    };
    const b = {
      kind: 'approve',
      storeId: storeB,
      storeName: 'Store B',
      date: day,
      orders: 1,
      lines: 1,
    };
    expect<unknown>(await todosOf('manager')).toEqual([{ ...a, estimate: '3000.00' }]);
    expect<unknown>(await todosOf('managerNoPrices')).toEqual([{ ...a, estimate: null }]);
    expect<unknown>(await todosOf('twoStores')).toEqual([
      { ...a, estimate: '3000.00' },
      { ...b, estimate: null },
    ]);
    expect<unknown>(only(await todosOf('lead'), 'approve')).toEqual([
      { ...a, estimate: '3000.00' },
      { ...b, estimate: '4000.00' },
    ]);
    // They review nothing.
    for (const who of ['staff', 'cashier', 'buyerB', 'buyerAB'] as const) {
      expect<unknown>(only(await todosOf(who), 'approve')).toEqual([]);
    }

    // Held by another reviewer: not waiting for the manager any more.
    await people.admin.caller.order.claim({ sessionId: first });
    expect<unknown>(await todosOf('manager')).toEqual([
      { ...a, orders: 1, lines: 1, estimate: '1000.00' },
    ]);
    expect(only(await todosOf('admin'), 'approve')[0]).toMatchObject({ orders: 2, lines: 2 });
    await people.admin.caller.order.releaseClaim({ sessionId: first });
  });

  test('reviewed orders wait for whoever may start the purchase, with a sum only over stores they may price', async () => {
    const { storeA, storeB, rice } = fix!;
    await order(storeB, [[rice, '5']], 'approved');
    expect<unknown>(only(await todosOf('buyerB'), 'buy')).toEqual([
      { kind: 'buy', orders: 1, stores: 1, estimate: '5000.00' },
    ]);
    expect<unknown>(only(await todosOf('buyerAB'), 'buy')).toEqual([
      { kind: 'buy', orders: 1, stores: 1, estimate: '5000.00' },
    ]);
    await order(storeA, [[rice, '1']], 'approved');
    // Store A's order is not store B's buyer's to buy.
    expect<unknown>(only(await todosOf('buyerB'), 'buy')).toEqual([
      { kind: 'buy', orders: 1, stores: 1, estimate: '5000.00' },
    ]);
    // Both stores, one of them without prices: no sum that would give it away.
    expect<unknown>(only(await todosOf('buyerAB'), 'buy')).toEqual([
      { kind: 'buy', orders: 2, stores: 2, estimate: null },
    ]);
    expect<unknown>(only(await todosOf('lead'), 'buy')).toEqual([
      { kind: 'buy', orders: 2, stores: 2, estimate: '6000.00' },
    ]);
    // Managers and staff start no purchase.
    for (const who of ['manager', 'staff', 'cashier'] as const) {
      expect<unknown>(only(await todosOf(who), 'buy')).toEqual([]);
    }
  });

  test('face enrolments wait for those who manage attendance at the store', async () => {
    const { db, orgId, storeA, storeB, people } = fix!;
    await db
      .insert(s.attendanceFaceEnrollments)
      .values({ orgId, memberId: people.staff.memberId, storeId: storeA });
    await db
      .insert(s.attendanceFaceEnrollments)
      .values({ orgId, memberId: people.buyerB.memberId, storeId: storeB });
    await db
      .insert(s.attendanceFaceEnrollments)
      .values({ orgId, memberId: people.manager.memberId, storeId: storeA });
    const at = (storeId: string, storeName: string, n: number) => ({
      kind: 'enroll',
      storeId,
      storeName,
      date: todayInTz(TZ),
      people: n,
    });
    // One's own is not one's own to accept.
    expect<unknown>(only(await todosOf('manager'), 'enroll')).toEqual([at(storeA, 'Store A', 1)]);
    expect<unknown>(only(await todosOf('twoStores'), 'enroll')).toEqual([
      at(storeA, 'Store A', 2),
      at(storeB, 'Store B', 1),
    ]);
    expect<unknown>(only(await todosOf('lead'), 'enroll')).toEqual([
      at(storeA, 'Store A', 2),
      at(storeB, 'Store B', 1),
    ]);
    expect<unknown>(only(await todosOf('staff'), 'enroll')).toEqual([]);
  });

  test('the list is in one order, and who sees no prices gets no amount anywhere', async () => {
    expect(await kindsOf('admin')).toEqual([
      'approve',
      'approve',
      'purchase',
      'buy',
      'enroll',
      'enroll',
    ]);
    expect(await kindsOf('lead')).toEqual(['approve', 'approve', 'buy', 'enroll', 'enroll']);
    for (const who of ['staff', 'cashier', 'managerNoPrices'] as const) {
      const answer = await fix!.people[who].caller.home.today();
      expect(amounts(answer).filter((v) => v !== null)).toEqual([]);
    }
    // And those who do, get them: the check above is not empty by accident.
    expect(amounts(await fix!.people.lead.caller.home.today()).length).toBe(3);
    expect(amounts(await fix!.people.managerNoPrices.caller.home.today()).length).toBe(1);
  });
});
