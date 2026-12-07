/**
 * 2026-10-21 FE-08 (F6-02): admin audit rows render as readable
 * sentences, including the two-segment action keys that used to show
 * the verb as "?".
 */
import { describe, expect, test } from 'bun:test';
import {
  auditCategory,
  describeAuditRow,
  parseAuditAction,
  type AuditRowLike,
} from '../auditSentence';
import { createI18n, loadCatalog } from '@compass/i18n';
import { roleLabeller } from '../../../../lib/roleLabels';

const loc = {
  unknown: '?',
  system: 'System',
  roleName: (role: { slug: string; name?: string | null }) => role.name ?? role.slug,
  permission: (key: string) => `perm(${key})`,
  localName: (names: Record<string, string>) => names.en ?? Object.values(names)[0] ?? '',
  day: (iso: string) => `day(${iso})`,
};

const labels = (over: Partial<NonNullable<AuditRowLike['labels']>> = {}) => ({
  memberName: null,
  roleName: null,
  storeName: null,
  toStoreName: null,
  targetName: null,
  targetNames: null,
  ...over,
});

const actor = { displayName: 'Aziz' };

describe('parseAuditAction', () => {
  test('three-segment keys', () => {
    expect(parseAuditAction('admin.sku.update')).toEqual({ object: 'sku', verb: 'update' });
    expect(parseAuditAction('platform.subscription.update')).toEqual({
      object: 'subscription',
      verb: 'update',
    });
  });

  test('known two-segment keys no longer lose their verb', () => {
    expect(parseAuditAction('admin.memberAssignStore')).toEqual({
      object: 'member',
      verb: 'assignStore',
    });
    expect(parseAuditAction('admin.memberInviteRevoke')).toEqual({
      object: 'memberInvite',
      verb: 'revoke',
    });
    expect(parseAuditAction('admin.orgFinanceUpdate')).toEqual({
      object: 'orgFinance',
      verb: 'update',
    });
  });

  test('unknown two-segment camelCase splits on the last word', () => {
    expect(parseAuditAction('admin.fooBarArchive')).toEqual({ object: 'fooBar', verb: 'archive' });
    expect(parseAuditAction('admin.thing')).toEqual({ object: 'thing', verb: '' });
    expect(parseAuditAction('weird')).toEqual({ object: 'weird', verb: '' });
  });
});

describe('auditCategory', () => {
  test.each([
    ['admin.role.grant', 'roles'],
    ['admin.memberPermission.deny', 'roles'],
    ['admin.store.cloneRoles', 'roles'],
    ['admin.member.setStatus', 'people'],
    ['admin.memberInviteCreate', 'people'],
    ['admin.memberInviteByTgId', 'people'],
    ['admin.memberAssignStore', 'stores'],
    ['admin.memberTransferStore', 'stores'],
    ['admin.store.update', 'stores'],
    ['admin.sku.create', 'catalog'],
    ['admin.expenseTemplate.delete', 'catalog'],
    ['admin.orgFinanceUpdate', 'other'],
    ['platform.subscription.update', 'other'],
  ] as const)('%s → %s', (action, cat) => {
    expect(auditCategory(action)).toBe(cat);
  });
});

describe('describeAuditRow', () => {
  test('role grant names actor, member and role', () => {
    const s = describeAuditRow(
      {
        action: 'admin.role.grant',
        inputs: { roleSlug: 'manager' },
        actor,
        labels: labels({ memberName: 'Ali', roleName: 'Manager', storeName: 'Chilonzor' }),
      },
      loc,
    );
    expect(s).toMatchObject({
      key: 'ops.audit.s.roleGrant',
      category: 'roles',
      tone: 'success',
      params: { actor: 'Aziz', member: 'Ali', role: 'Manager' },
    });
  });

  test('role revoke of a removed member falls back to placeholders / slug', () => {
    const s = describeAuditRow(
      { action: 'admin.role.revoke', inputs: { roleSlug: 'staff' }, actor: null, labels: labels() },
      loc,
    );
    expect(s.key).toBe('ops.audit.s.roleRevoke');
    expect(s.tone).toBe('danger');
    expect(s.params).toEqual({ actor: '?', member: '?', role: 'staff' });
  });

  test('two-segment store transfer', () => {
    const s = describeAuditRow(
      {
        action: 'admin.memberTransferStore',
        inputs: {},
        actor,
        labels: labels({ memberName: 'Ali', storeName: 'A', toStoreName: 'B' }),
      },
      loc,
    );
    expect(s.key).toBe('ops.audit.s.storeTransfer');
    expect(s.params).toMatchObject({ member: 'Ali', from: 'A', to: 'B' });
  });

  test('member status: suspend vs reactivate', () => {
    const row = (status: string): AuditRowLike => ({
      action: 'admin.member.setStatus',
      inputs: { status },
      actor,
      labels: labels({ memberName: 'Ali' }),
    });
    expect(describeAuditRow(row('suspended'), loc)).toMatchObject({
      key: 'ops.audit.s.memberSuspend',
      tone: 'danger',
    });
    expect(describeAuditRow(row('active'), loc).key).toBe('ops.audit.s.memberReactivate');
  });

  test('catalog: localized names, archive via update, restore', () => {
    const base = { actor, labels: labels({ targetNames: { en: 'Onion', zh: '洋葱' } }) };
    expect(
      describeAuditRow({ ...base, action: 'admin.sku.create', inputs: {} }, loc),
    ).toMatchObject({ key: 'ops.audit.s.catalogCreate', object: 'sku', params: { name: 'Onion' } });
    expect(
      describeAuditRow({ ...base, action: 'admin.sku.update', inputs: { isArchived: true } }, loc)
        .key,
    ).toBe('ops.audit.s.catalogArchive');
    expect(
      describeAuditRow({ ...base, action: 'admin.sku.update', inputs: { isArchived: false } }, loc)
        .key,
    ).toBe('ops.audit.s.catalogRestore');
    expect(
      describeAuditRow(
        {
          action: 'admin.supplier.delete',
          inputs: {},
          actor,
          labels: labels({ targetName: 'Bazaar' }),
        },
        loc,
      ),
    ).toMatchObject({ key: 'ops.audit.s.catalogArchive', params: { name: 'Bazaar' } });
  });

  test('a grant from the command line was made by the system', () => {
    const row = {
      action: 'admin.role.grant',
      inputs: { memberId: 'm1', roleId: 'r1', scopeType: 'global', scopeId: null },
      actor: null,
      labels: labels({ memberName: 'Dilnoza', roleName: 'Super admin' }),
    };
    expect(describeAuditRow({ ...row, bySystem: true }, loc)).toMatchObject({
      key: 'ops.audit.s.roleGrant',
      params: { actor: 'System', member: 'Dilnoza', role: 'Super admin' },
    });
    // A row whose author is gone is not the system's.
    expect(describeAuditRow({ ...row, bySystem: false }, loc).params.actor).toBe('?');
  });

  test('a role is named through the role localizer, with its slug', () => {
    const seen: { slug: string; name?: string | null }[] = [];
    const s = describeAuditRow(
      {
        action: 'admin.role.grant',
        inputs: { memberId: 'm1', roleId: 'r1' },
        actor,
        labels: labels({ memberName: 'Ali', roleName: 'Super Admin', roleSlug: 'super_admin' }),
      },
      {
        ...loc,
        roleName: (role) => {
          seen.push(role);
          return 'Super administrator';
        },
      },
    );
    expect(seen).toEqual([{ slug: 'super_admin', name: 'Super Admin' }]);
    expect(s.params.role).toBe('Super administrator');
  });

  test('a permission override names the permission, not its key', () => {
    const row = (verb: string, inputs: Record<string, unknown>) =>
      describeAuditRow(
        {
          action: `admin.memberPermission.${verb}`,
          inputs,
          actor,
          labels: labels({ memberName: 'Ali' }),
        },
        loc,
      );
    expect(row('allow', { memberId: 'm1', permissionKey: 'order.approve' })).toMatchObject({
      key: 'ops.audit.s.permissionAllow',
      tone: 'success',
      params: { actor: 'Aziz', member: 'Ali', permission: 'perm(order.approve)' },
    });
    expect(row('deny', { permissionKey: 'prices.view' })).toMatchObject({
      key: 'ops.audit.s.permissionDeny',
      params: { permission: 'perm(prices.view)' },
    });
    expect(row('revoke', { permissionKey: 'prices.view' })).toMatchObject({
      key: 'ops.audit.s.permissionRevoke',
      params: { permission: 'perm(prices.view)' },
    });
    expect(row('allow', {}).params.permission).toBe('?');
  });

  test('in the catalogs the sentence carries the permission name', async () => {
    await Promise.all([loadCatalog('en'), loadCatalog('zh')]);
    const want = {
      en: 'Aziz denied Ali: View price history',
      zh: 'Aziz 为 Ali 禁止了「查看价格历史」',
    };
    for (const lang of ['en', 'zh'] as const) {
      const { t } = createI18n(lang);
      const s = describeAuditRow(
        {
          action: 'admin.memberPermission.deny',
          inputs: { permissionKey: 'prices.view' },
          actor,
          labels: labels({ memberName: 'Ali' }),
        },
        { ...loc, permission: (key) => roleLabeller(t).permission(key, null) },
      );
      expect(t(s.key, s.params)).toBe(want[lang]);
    }
  });

  // P2-02 (2026-12): which interface a store's people, or a person, are shown.
  test('a change of interface says for whom and which way', () => {
    const labels = {
      memberName: 'Aziz',
      roleName: null,
      storeName: 'Seoul',
      toStoreName: null,
      targetName: null,
      targetNames: null,
    };
    const say = (action: string, inputs: Record<string, unknown>) =>
      describeAuditRow({ action, inputs, actor, labels }, loc);
    expect(say('admin.store.setUi', { variant: 'next' })).toMatchObject({
      key: 'ops.audit.s.uiStoreNext',
      category: 'stores',
      params: { store: 'Seoul' },
    });
    expect(say('admin.store.setUi', { variant: null }).key).toBe('ops.audit.s.uiStoreClassic');
    expect(say('admin.member.setUi', { variant: 'next' })).toMatchObject({
      key: 'ops.audit.s.uiMemberNext',
      params: { member: 'Aziz' },
    });
    expect(say('admin.member.setUi', { variant: 'classic' }).key).toBe(
      'ops.audit.s.uiMemberClassic',
    );
    expect(say('admin.member.setUi', { variant: null }).key).toBe('ops.audit.s.uiMemberUnset');
    // The person went back on their own: the actor is the person.
    expect(say('admin.member.setUi', { variant: 'classic', self: true }).key).toBe(
      'ops.audit.s.uiSelfClassic',
    );
  });

  test('rows from an older server (no labels) still render', () => {
    const s = describeAuditRow({ action: 'admin.store.update', inputs: {}, actor }, loc);
    expect(s).toMatchObject({ key: 'ops.audit.s.storeUpdate', params: { store: '?' } });
  });

  test('a purge says what it deleted (ADM2-05)', () => {
    const session = describeAuditRow(
      {
        action: 'admin.purge.session',
        inputs: { sessionId: 's1', orderDate: '2026-11-08', storeId: 'st1', memberId: 'm1' },
        actor,
        labels: labels({ storeName: 'Chilonzor', memberName: 'Dilnoza' }),
      },
      loc,
    );
    expect(session).toMatchObject({
      key: 'ops.audit.s.purgeSession',
      tone: 'danger',
      params: { actor: 'Aziz', date: 'day(2026-11-08)', store: 'Chilonzor', member: 'Dilnoza' },
    });
    expect(
      describeAuditRow(
        {
          action: 'admin.purge.run',
          inputs: { runId: 'r1', runDate: '2026-11-08', runIndex: 1 },
          actor,
          labels: labels(),
        },
        loc,
      ),
    ).toMatchObject({ key: 'ops.audit.s.purgeRun', params: { date: 'day(2026-11-08)', n: '2' } });
    expect(
      describeAuditRow({ action: 'admin.purge.date', inputs: { date: '2026-11-07' }, actor }, loc),
    ).toMatchObject({ key: 'ops.audit.s.purgeDate', params: { date: 'day(2026-11-07)' } });
    expect(describeAuditRow({ action: 'admin.purge.all', inputs: {}, actor }, loc)).toMatchObject({
      key: 'ops.audit.s.purgeAll',
      tone: 'danger',
    });
  });

  test('a purge row from before says what went, without the day (ADM2-14)', () => {
    expect(
      describeAuditRow({ action: 'admin.purge.session', inputs: { sessionId: 's1' }, actor }, loc),
    ).toMatchObject({
      key: 'ops.audit.s.purgeSessionNoDate',
      tone: 'danger',
      params: { actor: 'Aziz' },
    });
    expect(
      describeAuditRow(
        { action: 'admin.purge.run', inputs: { runId: 'r1', sessionIds: ['s1'] }, actor },
        loc,
      ),
    ).toMatchObject({ key: 'ops.audit.s.purgeRunNoDate', tone: 'danger' });
  });

  test('a catalog import counts the products it added (ADM2-14)', () => {
    expect(
      describeAuditRow(
        {
          action: 'admin.catalog.import',
          inputs: {
            sourceOrgId: 'o2',
            includeSuppliers: true,
            summary: { skus: { created: 12, existing: 3 } },
          },
          actor,
        },
        loc,
      ),
    ).toMatchObject({
      key: 'ops.audit.s.catalogImport',
      category: 'catalog',
      object: 'catalog',
      params: { actor: 'Aziz', n: '12' },
    });
  });

  test('unknown action → generic sentence with parsed words', () => {
    const s = describeAuditRow(
      { action: 'admin.fooBarArchive', inputs: null, actor, labels: null },
      loc,
    );
    expect(s).toMatchObject({
      key: 'ops.audit.s.generic',
      category: 'other',
      params: { actor: 'Aziz', object: 'fooBar', verb: 'archive' },
    });
  });
});
