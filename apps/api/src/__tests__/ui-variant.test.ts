/**
 * Roadmap P2-02 (2026-12): which of the two interfaces a person is shown.
 *
 * The setting is on the store (`inventory.stores.ui_variant`) and on the
 * person (`auth.members.ui_variant`); the session carries the outcome and
 * `shellVariant` reads it. Three rules: the person's own setting; else,
 * for a person of the store, the store they are working in; else classic.
 *
 * Run with: DATABASE_URL=… bun test apps/api/src/__tests__/ui-variant.test.ts
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema as s } from '@compass/db';
import { shellVariant } from '@compass/contracts';
import { appRouter } from '../trpc/router';
import { SHOULD_RUN } from './helpers/pg';
import { callerFor } from './helpers/ctx';
import { seedMember, seedRoles, sessionOf, type SeededMember } from './helpers/fixtures';
import { codeOf, pgErrorOf } from './helpers/errors';
import { cleanUpAfterAll, noteOrg } from './helpers/cleanup';

cleanUpAfterAll();

type Caller = ReturnType<typeof appRouter.createCaller>;
interface Fixture {
  db: ReturnType<typeof getDb>;
  orgId: string;
  /** The store that is switched to the new interface. */
  a: string;
  /** A store that is never switched. */
  b: string;
  owner: SeededMember;
  /** Store staff at A. */
  staff: SeededMember;
  /** Store staff at A and B. */
  staffOfBoth: SeededMember;
  /** Manages store A (may manage its people, not the organisation). */
  manager: SeededMember;
  /** Buys for A and B; the role is held at the stores, as it is in practice. */
  buyer: SeededMember;
  otherOrgStoreId: string;
}
let fix: Fixture | null = null;

const as = async (who: SeededMember): Promise<Caller> =>
  callerFor(await sessionOf(fix!.orgId, who));
const uiOf = async (who: SeededMember) => (await (await as(who)).auth.me()).ui;
/** The audit rows about the interface, oldest first. */
async function auditRows() {
  const { db, orgId } = fix!;
  return db
    .select({
      action: s.policyDecisions.action,
      resourceId: s.policyDecisions.resourceId,
      inputs: s.policyDecisions.inputs,
      actorId: s.policyDecisions.actorId,
    })
    .from(s.policyDecisions)
    .where(
      and(
        eq(s.policyDecisions.orgId, orgId),
        inArray(s.policyDecisions.action, ['admin.store.setUi', 'admin.member.setUi']),
      ),
    )
    .orderBy(s.policyDecisions.occurredAt);
}

beforeAll(async () => {
  if (!SHOULD_RUN) return;
  const db = getDb(undefined, { system: 'maintenance' });
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const [org] = await db
    .insert(s.organizations)
    .values({ slug: `uivar-${suffix}`, name: 'Two interfaces', localeDefault: 'en' })
    .returning();
  const [other] = await db
    .insert(s.organizations)
    .values({ slug: `uivar-other-${suffix}`, name: 'Another organisation', localeDefault: 'en' })
    .returning();
  noteOrg(org!.id);
  noteOrg(other!.id);
  const orgId = org!.id;
  const roles = await seedRoles(db, orgId, ['super_admin', 'manager', 'purchaser', 'staff']);
  const store = async (owner: string, name: string) => {
    const [row] = await db
      .insert(s.stores)
      .values({ orgId: owner, name, code: `${name}-${suffix.slice(-6)}` })
      .returning();
    return row!.id;
  };
  const a = await store(orgId, 'A');
  const b = await store(orgId, 'B');
  const at = (roleId: string, ...stores: string[]) =>
    stores.map((storeId) => ({ roleId, storeId }));
  fix = {
    db,
    orgId,
    a,
    b,
    otherOrgStoreId: await store(other!.id, 'X'),
    owner: await seedMember(db, orgId, {
      name: 'Owner',
      roles: [{ roleId: roles.super_admin!, storeId: null }],
    }),
    staff: await seedMember(db, orgId, {
      name: 'Staff of A',
      stores: [a],
      roles: at(roles.staff!, a),
    }),
    staffOfBoth: await seedMember(db, orgId, {
      name: 'Staff of both',
      stores: [a, b],
      roles: at(roles.staff!, a, b),
    }),
    manager: await seedMember(db, orgId, {
      name: 'Manager of A',
      stores: [a],
      roles: at(roles.manager!, a),
    }),
    buyer: await seedMember(db, orgId, {
      name: 'Buyer',
      stores: [a, b],
      roles: at(roles.purchaser!, a, b),
    }),
  };
});

describe.skipIf(!SHOULD_RUN)('which interface a person is shown (PG-gated)', () => {
  test('nothing set: everyone is shown the classic one', async () => {
    const { a, owner, staff, buyer } = fix!;
    for (const who of [owner, staff, buyer]) {
      const ui = await uiOf(who);
      expect(ui).toEqual({ own: null, stores: {} });
      expect(shellVariant(ui, a)).toBe('classic');
    }
  });

  test('rule 2: a store’s setting moves the people of that store, in that store', async () => {
    const { a, b, owner, staff, staffOfBoth, manager } = fix!;
    const res = await (
      await as(owner)
    ).admin.setUiVariant({ target: { kind: 'store', storeId: a }, variant: 'next' });
    expect(res).toEqual({ variant: 'next' });

    expect(shellVariant(await uiOf(staff), a)).toBe('next');
    expect(shellVariant(await uiOf(manager), a)).toBe('next');
    // Someone of both stores follows the one they are working in.
    const both = await uiOf(staffOfBoth);
    expect(both).toEqual({ own: null, stores: { [a]: 'next' } });
    expect(shellVariant(both, a)).toBe('next');
    expect(shellVariant(both, b)).toBe('classic');
  });

  test('rule 3: a buyer and an administrator do not follow a store', async () => {
    const { a, owner, buyer } = fix!;
    // The buyer holds the role at store A, which is on the new interface.
    expect(await uiOf(buyer)).toEqual({ own: null, stores: {} });
    expect(shellVariant(await uiOf(buyer), a)).toBe('classic');
    expect(shellVariant(await uiOf(owner), a)).toBe('classic');
  });

  test('rule 1: the person’s own setting wins, and clearing it follows the store again', async () => {
    const { a, owner, staff, buyer } = fix!;
    const admin = await as(owner);
    const member = (who: SeededMember) => ({ kind: 'member' as const, memberId: who.memberId });

    await admin.admin.setUiVariant({ target: member(buyer), variant: 'next' });
    expect(shellVariant(await uiOf(buyer), null)).toBe('next');

    await admin.admin.setUiVariant({ target: member(staff), variant: 'classic' });
    expect(await uiOf(staff)).toEqual({ own: 'classic', stores: { [a]: 'next' } });
    expect(shellVariant(await uiOf(staff), a)).toBe('classic');

    await admin.admin.setUiVariant({ target: member(staff), variant: null });
    expect(shellVariant(await uiOf(staff), a)).toBe('next');
  });

  test('a person shown the new interface can leave it on their own', async () => {
    const { a, staffOfBoth } = fix!;
    const session = await (await as(staffOfBoth)).auth.leaveNextUi();
    expect(session.ui).toEqual({ own: 'classic', stores: { [a]: 'next' } });
    expect(shellVariant(session.ui, a)).toBe('classic');
    const rows = await auditRows();
    const last = rows.at(-1)!;
    expect(last).toMatchObject({
      action: 'admin.member.setUi',
      resourceId: staffOfBoth.memberId,
      actorId: staffOfBoth.userId,
    });
    expect(last.inputs).toMatchObject({ variant: 'classic', was: null, self: true });
  });

  test('every change is in the audit, once; the same value again is not a change', async () => {
    const { a, owner } = fix!;
    const before = await auditRows();
    expect(before[0]).toMatchObject({ action: 'admin.store.setUi', resourceId: a });
    expect(before[0]!.inputs).toMatchObject({ storeId: a, variant: 'next', was: null });
    await (
      await as(owner)
    ).admin.setUiVariant({ target: { kind: 'store', storeId: a }, variant: 'next' });
    expect((await auditRows()).length).toBe(before.length);
  });

  test('the admin lists carry the settings', async () => {
    const { a, b, owner, buyer, staff } = fix!;
    const admin = await as(owner);
    const stores = await admin.admin.storeList();
    expect(stores.find((st) => st.id === a)?.uiVariant).toBe('next');
    expect(stores.find((st) => st.id === b)?.uiVariant).toBeNull();
    const members = await admin.admin.memberList();
    expect(members.find((m) => m.memberId === buyer.memberId)?.uiVariant).toBe('next');
    expect(members.find((m) => m.memberId === staff.memberId)?.uiVariant).toBeNull();
  });

  test('only an administrator of the organisation may set it', async () => {
    const { a, manager, staff } = fix!;
    const input = { target: { kind: 'store' as const, storeId: a }, variant: 'classic' as const };
    expect(await codeOf(async () => (await as(manager)).admin.setUiVariant(input))).toBe(
      'FORBIDDEN',
    );
    expect(await codeOf(async () => (await as(staff)).admin.setUiVariant(input))).toBe('FORBIDDEN');
    // Nor may a manager set a person's.
    expect(
      await codeOf(async () =>
        (await as(manager)).admin.setUiVariant({
          target: { kind: 'member', memberId: staff.memberId },
          variant: 'next',
        }),
      ),
    ).toBe('FORBIDDEN');
  });

  test('another organisation’s store is not found', async () => {
    const { owner, otherOrgStoreId } = fix!;
    expect(
      await codeOf(async () =>
        (await as(owner)).admin.setUiVariant({
          target: { kind: 'store', storeId: otherOrgStoreId },
          variant: 'next',
        }),
      ),
    ).toBe('NOT_FOUND');
  });

  test('the database refuses a value it does not know', async () => {
    const { db, b, staff } = fix!;
    const store = await pgErrorOf(() =>
      db.update(s.stores).set({ uiVariant: 'v3' }).where(eq(s.stores.id, b)),
    );
    expect(store?.constraint).toBe('stores_ui_variant_check');
    const member = await pgErrorOf(() =>
      db.update(s.members).set({ uiVariant: 'v3' }).where(eq(s.members.id, staff.memberId)),
    );
    expect(member?.constraint).toBe('members_ui_variant_check');
  });

  test('clearing a store’s setting puts its people back on the classic one', async () => {
    const { a, owner, manager } = fix!;
    await (
      await as(owner)
    ).admin.setUiVariant({ target: { kind: 'store', storeId: a }, variant: null });
    expect(await uiOf(manager)).toEqual({ own: null, stores: {} });
    expect(shellVariant(await uiOf(manager), a)).toBe('classic');
  });
});
