/**
 * Roadmap P2-07 (2026-12): a store's business day.
 *
 * `inventory.stores.business_day_starts_at` says when a store's day
 * starts; before that time of day it is still the day before. Orders, the
 * daily close and the session all read it through one function. With the
 * default, midnight, everything is dated on the calendar day as before.
 *
 * The clock is real, so the organisation is put in a zone where it is
 * about 06:00 now: a store whose day starts at 12:00 is then in
 * yesterday's business day, and no date changes while the file runs.
 *
 * Run with: DATABASE_URL=… bun test apps/api/src/__tests__/store-business-day.test.ts
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { getDb, schema as s } from '@compass/db';
import { nextDate, todayInTz } from '@compass/domain';
import { appRouter } from '../trpc/router';
import { SHOULD_RUN } from './helpers/pg';
import { callerFor } from './helpers/ctx';
import { seedMember, seedRoles, sessionOf } from './helpers/fixtures';
import { errorOf, pgErrorOf } from './helpers/errors';
import { cleanUpAfterAll, noteOrg } from './helpers/cleanup';

cleanUpAfterAll();

/** `Etc/GMT±N` in which it is between 06:00 and 07:00 at `at`. */
function earlyMorningZone(at: Date): string {
  const ahead = ((6 - at.getUTCHours() + 36) % 24) - 12; // −12 … +11
  if (ahead === 0) return 'UTC';
  return `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
}
const TZ = earlyMorningZone(new Date());

type Caller = ReturnType<typeof appRouter.createCaller>;
interface Fixture {
  db: ReturnType<typeof getDb>;
  orgId: string;
  /** Its day starts at midnight (the default). */
  plainStoreId: string;
  /** Its day starts at 12:00: at 06:00 it is still yesterday there. */
  lateStoreId: string;
  skuId: string;
  owner: Caller;
  ownerIds: { userId: string; memberId: string };
}
let fix: Fixture | null = null;

beforeAll(async () => {
  if (!SHOULD_RUN) return;
  const db = getDb(undefined, { system: 'maintenance' });
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const [org] = await db
    .insert(s.organizations)
    .values({ slug: `bizday-${suffix}`, name: 'Business day', localeDefault: 'en', timezone: TZ })
    .returning();
  noteOrg(org!.id);
  const orgId = org!.id;
  const roleIds = await seedRoles(db, orgId, ['super_admin']);
  const [plain] = await db
    .insert(s.stores)
    .values({ orgId, name: 'Plain', code: `BP-${suffix.slice(-6)}` })
    .returning();
  const [late] = await db
    .insert(s.stores)
    .values({ orgId, name: 'Late', code: `BL-${suffix.slice(-6)}`, businessDayStartsAt: '12:00' })
    .returning();
  const [sku] = await db
    .insert(s.skus)
    .values({ orgId, code: `BD-${suffix.slice(-8)}`, names: { en: 'Rice' }, unit: 'kg', step: '1' })
    .returning();
  const who = await seedMember(db, orgId, {
    name: 'Business day owner',
    stores: [plain!.id, late!.id],
    roles: [{ roleId: roleIds.super_admin!, storeId: null }],
  });
  fix = {
    db,
    orgId,
    plainStoreId: plain!.id,
    lateStoreId: late!.id,
    skuId: sku!.id,
    owner: callerFor(await sessionOf(orgId, who)),
    ownerIds: who,
  };
});

describe.skipIf(!SHOULD_RUN)("a store's business day (PG-gated)", () => {
  test('a new store starts its day at midnight', async () => {
    const { db, plainStoreId } = fix!;
    const [row] = await db
      .select({ startsAt: s.stores.businessDayStartsAt })
      .from(s.stores)
      .where(eq(s.stores.id, plainStoreId));
    expect(row?.startsAt).toBe('00:00:00');
  });

  test('the database refuses a start after midday', async () => {
    const { db, plainStoreId } = fix!;
    const err = await pgErrorOf(() =>
      db
        .update(s.stores)
        .set({ businessDayStartsAt: '18:00' })
        .where(eq(s.stores.id, plainStoreId)),
    );
    expect(err?.code).toBe('23514');
    expect(err?.constraint).toBe('stores_business_day_starts_at_check');
  });

  test("the session carries each store's zone and start of day", async () => {
    const { orgId, ownerIds, plainStoreId, lateStoreId } = fix!;
    const session = await callerFor(await sessionOf(orgId, ownerIds)).auth.me();
    const byId = new Map(session.stores.map((st) => [st.id, st]));
    expect(byId.get(plainStoreId)).toMatchObject({ timeZone: TZ, dayStartsAt: '00:00' });
    expect(byId.get(lateStoreId)).toMatchObject({ timeZone: TZ, dayStartsAt: '12:00' });
  });

  test('with the default start, an order and the daily close are dated today', async () => {
    const { owner, plainStoreId, skuId } = fix!;
    const today = todayInTz(TZ);
    await owner.order.adjustItem({ storeId: plainStoreId, skuId, qty: '2' });
    const session = await owner.order.todaySession({ storeId: plainStoreId });
    expect(session?.orderDate).toBe(today);
    expect((await owner.settlement.businessDate({ storeId: plainStoreId })).date).toBe(today);
  });

  test('before a later start it is still yesterday: a write frozen with that date starts the draft', async () => {
    const { owner, lateStoreId, skuId } = fix!;
    const yesterday = nextDate(todayInTz(TZ), -1);
    // The date the device froze, from the same function the server uses.
    const out = await owner.order.adjustItem({
      storeId: lateStoreId,
      skuId,
      qty: '2',
      date: yesterday,
    });
    // Asked without a date, the server names the same day.
    const session = await owner.order.todaySession({ storeId: lateStoreId });
    expect(session?.id).toBe(out.sessionId);
    expect(session?.orderDate).toBe(yesterday);
    expect((await owner.order.todayBatches({ storeId: lateStoreId })).length).toBe(1);
    expect((await owner.settlement.businessDate({ storeId: lateStoreId })).date).toBe(yesterday);
  });

  test('a write without a date lands in the same draft', async () => {
    const { owner, lateStoreId, skuId } = fix!;
    const before = await owner.order.todaySession({ storeId: lateStoreId });
    const out = await owner.order.adjustItem({ storeId: lateStoreId, skuId, qty: '3' });
    expect(out.sessionId).toBe(before!.id);
  });

  test('the calendar date is ahead of a store whose day has not started', async () => {
    const { owner, lateStoreId, skuId } = fix!;
    const err = await errorOf(() =>
      owner.order.adjustItem({ storeId: lateStoreId, skuId, qty: '1', date: todayInTz(TZ) }),
    );
    expect(err?.code).toBe('PRECONDITION_FAILED');
    expect(err?.message).toBe('order.errors.deviceDateAhead');
  });

  test('a date before the business date is stale, as before', async () => {
    const { owner, lateStoreId, skuId } = fix!;
    const err = await errorOf(() =>
      owner.order.adjustItem({
        storeId: lateStoreId,
        skuId,
        qty: '1',
        date: nextDate(todayInTz(TZ), -2),
      }),
    );
    expect(err?.code).toBe('PRECONDITION_FAILED');
    expect(err?.message).toBe('order.errors.staleOfflineEdit');
  });
});
