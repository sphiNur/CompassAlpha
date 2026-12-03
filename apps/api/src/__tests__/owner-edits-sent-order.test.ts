/**
 * The person who sent an order changes it in place until a reviewer picks
 * it up (domain: assertCanEditSession), through `order.adjustItem` with
 * the order's id and their own member id as the line's owner. That is what
 * the order page sends from "Add or change items" on a sent order.
 *
 * Locked in:
 *   1. a changed quantity and a newly added product land on the SENT
 *      order, which stays "submitted" (it does not leave the review queue);
 *   2. no second order is started for that store and day;
 *   3. a reviewer who approves the version they saw before the change is
 *      refused (staleSeq), and approves the current one after reading it;
 *   4. once a reviewer has picked the order up, the owner's change is
 *      refused.
 *
 * Skipped when DATABASE_URL is unset OR SKIP_PG_TESTS=1.
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getDb, schema as s } from '@compass/db';
import { appRouter } from '../trpc/router';
import type { RequestContext } from '../trpc/context';
import { SHOULD_RUN } from './helpers/pg';
import { testContext } from './helpers/ctx';
import { orderStream } from './helpers/streams';
import { cleanUpAfterAll, noteOrg } from './helpers/cleanup';
import { seedMember, seedRoles } from './helpers/fixtures';

cleanUpAfterAll();

const ORDER_DATE = '2026-05-12';

interface Fixture {
  orgId: string;
  storeId: string;
  onionId: string;
  carrotId: string;
  staffMemberId: string;
  staff: RequestContext;
  reviewer: RequestContext;
  /** A sent order no one has picked up. */
  openOrder: string;
  /** A sent order the reviewer has picked up. */
  claimedOrder: string;
  claimedDate: string;
}

let fix: Fixture | null = null;

beforeAll(async () => {
  if (!SHOULD_RUN) return;
  const db = getDb(undefined, { system: 'maintenance' });
  const slug = `owneredit-${Date.now()}`;
  const [org] = await db
    .insert(s.organizations)
    .values({ slug, name: 'Owner edits sent order', localeDefault: 'en', timezone: 'UTC' })
    .returning();
  noteOrg(org!.id);
  const [store] = await db
    .insert(s.stores)
    .values({ orgId: org!.id, name: 'Edit Store', code: 'OE-' + slug.slice(-6) })
    .returning();

  // Real role bindings: the router reads a person's permissions in the
  // store from them, not from the session.
  const roles = await seedRoles(db, org!.id, ['staff', 'manager']);
  const person = (name: string, role: 'staff' | 'manager') =>
    seedMember(db, org!.id, {
      name,
      stores: [store!.id],
      roles: [{ roleId: roles[role]!, storeId: store!.id }],
    });
  const staff = await person('Staff', 'staff');
  const reviewer = await person('Reviewer', 'manager');

  const sku = async (code: string) => {
    const [row] = await db
      .insert(s.skus)
      .values({
        orgId: org!.id,
        code: `${code}-${slug.slice(-6)}`,
        names: { en: code },
        unit: 'kg',
        step: '0.5',
      })
      .returning();
    return row!.id;
  };
  const onionId = await sku('ONION');
  const carrotId = await sku('CARROT');

  const staffPerms = new Set(['order.draft', 'order.submit']);
  const reviewerPerms = new Set(['order.approve', 'order.claim']);
  const staffActor = { ...staff, permissions: staffPerms, isClaimer: false };
  const reviewerActor = { ...reviewer, permissions: reviewerPerms, isClaimer: false };

  const sendOrder = async (orderDate: string) => {
    const id = randomUUID();
    const order = orderStream(org!.id, id);
    await order.exec({
      type: 'StartDraft',
      orgId: org!.id,
      storeId: store!.id,
      orderDate,
      actor: staffActor,
    });
    await order.exec({
      type: 'AdjustItem',
      skuId: onionId,
      qty: '1',
      sku: { id: onionId, step: '0.5', unit: 'kg', isArchived: false },
      actor: staffActor,
    });
    await order.exec({ type: 'Submit', actor: staffActor });
    return { id, order };
  };
  const open = await sendOrder(ORDER_DATE);
  const claimedDate = '2026-05-13';
  const claimed = await sendOrder(claimedDate);
  await claimed.order.exec({ type: 'Claim', actor: reviewerActor });

  const ctxOf = (
    who: { userId: string; memberId: string },
    permissions: Set<string>,
    role: string,
  ) =>
    testContext({
      userId: who.userId,
      memberId: who.memberId,
      orgId: org!.id,
      orgTimezone: 'UTC',
      permissions,
      roleSlugs: new Set([role]),
    });
  fix = {
    orgId: org!.id,
    storeId: store!.id,
    onionId,
    carrotId,
    staffMemberId: staff.memberId,
    staff: ctxOf(staff, staffPerms, 'staff'),
    reviewer: ctxOf(reviewer, reviewerPerms, 'manager'),
    openOrder: open.id,
    claimedOrder: claimed.id,
    claimedDate,
  };
});

describe.skipIf(!SHOULD_RUN)('the sender changes a sent order before review (PG-gated)', () => {
  test('a changed line and an added product land on the sent order, which stays in the queue', async () => {
    if (!fix) throw new Error('fixture missing');
    const db = getDb(undefined, { system: 'maintenance' });
    const staff = appRouter.createCaller(fix.staff);
    const reviewer = appRouter.createCaller(fix.reviewer);

    // The version the reviewer's page holds: the order as it was sent.
    const lastSeq = async () =>
      (
        await db
          .select({ lastSeq: s.orderSessionsV.lastSeq })
          .from(s.orderSessionsV)
          .where(eq(s.orderSessionsV.id, fix!.openOrder))
      )[0]!.lastSeq;
    const seen = await lastSeq();

    const base = {
      storeId: fix.storeId,
      date: ORDER_DATE,
      sessionId: fix.openOrder,
      targetMemberId: fix.staffMemberId,
    };
    const changed = await staff.order.adjustItem({ ...base, skuId: fix.onionId, qty: '2.5' });
    const added = await staff.order.adjustItem({ ...base, skuId: fix.carrotId, qty: '1.5' });
    expect(changed.sessionId).toBe(fix.openOrder);
    expect(added.sessionId).toBe(fix.openOrder);
    // The sender did not become its reviewer.
    expect([...changed.applied, ...added.applied]).toEqual(['ItemAdjusted', 'ItemAdjusted']);

    const items = await db
      .select({ skuId: s.orderItemsV.skuId, qty: s.orderItemsV.qty })
      .from(s.orderItemsV)
      .where(eq(s.orderItemsV.sessionId, fix.openOrder));
    expect(Object.fromEntries(items.map((it) => [it.skuId, Number(it.qty)]))).toEqual({
      [fix.onionId]: 2.5,
      [fix.carrotId]: 1.5,
    });

    const sessions = await db
      .select({ id: s.orderSessionsV.id, status: s.orderSessionsV.status })
      .from(s.orderSessionsV)
      .where(
        and(
          eq(s.orderSessionsV.orgId, fix.orgId),
          eq(s.orderSessionsV.storeId, fix.storeId),
          eq(s.orderSessionsV.orderDate, ORDER_DATE),
        ),
      );
    expect(sessions).toEqual([{ id: fix.openOrder, status: 'submitted' }]);

    // The reviewer approves what they saw: refused, the order has changed.
    await expect(
      reviewer.order.approve({ sessionId: fix.openOrder, expectedSeq: seen }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: 'order.errors.staleSeq' });
    // Read again, the current version approves.
    const current = await lastSeq();
    expect(current).toBeGreaterThan(seen);
    await reviewer.order.approve({ sessionId: fix.openOrder, expectedSeq: current });

    // Approved: the sender can no longer change it.
    await expect(
      staff.order.adjustItem({ ...base, skuId: fix.onionId, qty: '3' }),
    ).rejects.toMatchObject({ message: 'order.errors.lockedByStatus' });
  });

  test('once a reviewer has picked the order up, the sender’s change is refused', async () => {
    if (!fix) throw new Error('fixture missing');
    const db = getDb(undefined, { system: 'maintenance' });
    const staff = appRouter.createCaller(fix.staff);
    await expect(
      staff.order.adjustItem({
        storeId: fix.storeId,
        date: fix.claimedDate,
        sessionId: fix.claimedOrder,
        targetMemberId: fix.staffMemberId,
        skuId: fix.onionId,
        qty: '4',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'order.errors.notEditor' });
    const items = await db
      .select({ qty: s.orderItemsV.qty })
      .from(s.orderItemsV)
      .where(eq(s.orderItemsV.sessionId, fix.claimedOrder));
    expect(items.map((it) => Number(it.qty))).toEqual([1]);
  });
});
