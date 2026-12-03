import { describe, expect, test } from 'bun:test';
import type { AuthSession } from '../../stores/authStore';
import {
  approvalStoreFilter,
  approverStoreIds,
  groupedByStore,
  isOneStore,
} from '../approvalScope';

const store = (id: string) => ({ id, name: id, code: null, isActive: true });
const session = (
  stores: string[],
  storePermissions: Record<string, string[]> | undefined,
  permissions: string[] = [],
) =>
  ({ stores: stores.map(store), storePermissions, permissions }) as unknown as Pick<
    AuthSession,
    'permissions' | 'storePermissions' | 'stores'
  >;

const owner = session(['hotel', 'seoul', 'magic'], undefined, ['order.approve', 'org.admin']);
const managerOfOne = session(['seoul'], { seoul: ['order.approve'] }, ['order.approve']);
const managerAndStaff = session(
  ['seoul', 'hotel'],
  { seoul: ['order.approve'], hotel: ['order.create'] },
  ['order.approve', 'order.create'],
);
const managerOfTwo = session(
  ['seoul', 'hotel'],
  { seoul: ['order.approve'], hotel: ['order.claim'] },
  ['order.approve', 'order.claim'],
);

describe('approverStoreIds', () => {
  test('the stores where the person approves or claims', () => {
    expect(approverStoreIds(owner)).toEqual(['hotel', 'seoul', 'magic']);
    expect(approverStoreIds(managerOfOne)).toEqual(['seoul']);
    expect(approverStoreIds(managerAndStaff)).toEqual(['seoul']);
    expect(approverStoreIds(managerOfTwo)).toEqual(['seoul', 'hotel']);
    expect(approverStoreIds(null)).toEqual([]);
  });
});

describe('approvalStoreFilter', () => {
  const at = (storeId: string) => ({ kind: 'specific', storeId }) as const;

  test('a manager of one store still sees that store only', () => {
    expect(approvalStoreFilter(managerOfOne, at('seoul'))).toEqual({ storeId: 'seoul' });
  });

  test('a manager who is staff elsewhere is not widened', () => {
    expect(approvalStoreFilter(managerAndStaff, at('seoul'))).toEqual({ storeId: 'seoul' });
    // In the store where they are staff the server answers with an empty queue.
    expect(approvalStoreFilter(managerAndStaff, at('hotel'))).toEqual({ storeId: 'hotel' });
  });

  test('someone who approves for several stores sees all of them, whatever store is picked', () => {
    expect(approvalStoreFilter(owner, at('hotel'))).toEqual({});
    expect(approvalStoreFilter(managerOfTwo, at('seoul'))).toEqual({});
  });

  test('"all stores" stays all, no store stays no query', () => {
    expect(approvalStoreFilter(owner, { kind: 'all' })).toEqual({});
    expect(approvalStoreFilter(managerOfOne, { kind: 'none' })).toBeNull();
  });

  test('isOneStore', () => {
    expect(isOneStore({ storeId: 'a' })).toBe(true);
    expect(isOneStore({})).toBe(false);
    expect(isOneStore(null)).toBe(false);
  });
});

describe('groupedByStore', () => {
  const row = (id: string, storeId: string) => ({ id, storeId });

  test('stores in the person’s order, rows in the order they came', () => {
    const rows = [row('1', 'seoul'), row('2', 'hotel'), row('3', 'seoul'), row('4', 'magic')];
    expect(
      groupedByStore(rows, ['hotel', 'seoul', 'magic']).map((g) => [
        g.storeId,
        g.rows.map((r) => r.id),
      ]),
    ).toEqual([
      ['hotel', ['2']],
      ['seoul', ['1', '3']],
      ['magic', ['4']],
    ]);
  });

  test('a store the session does not list goes last', () => {
    const rows = [row('1', 'gone'), row('2', 'hotel')];
    expect(groupedByStore(rows, ['hotel']).map((g) => g.storeId)).toEqual(['hotel', 'gone']);
  });

  test('no rows, no groups', () => {
    expect(groupedByStore([], ['hotel'])).toEqual([]);
  });
});
