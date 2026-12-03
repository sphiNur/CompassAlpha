import { describe, expect, it } from 'bun:test';
import { canSwitchStore, storeLineName } from '../storeContext';
import type { AuthSession } from '../../stores/authStore';

const store = (id: string) => ({ id, name: id, code: null, isActive: true });
const session = (permissions: string[], stores: AuthSession['stores']) => ({ permissions, stores });

describe('canSwitchStore', () => {
  it('lets org admins switch even with a single store', () => {
    expect(canSwitchStore(session(['org.admin'], [store('a')]))).toBe(true);
  });
  it('lets a non-admin with two or more stores switch', () => {
    expect(canSwitchStore(session(['users.manage'], [store('a'), store('b')]))).toBe(true);
  });
  it('keeps a single-store non-admin pinned', () => {
    expect(canSwitchStore(session(['users.manage'], [store('a')]))).toBe(false);
    expect(canSwitchStore(null)).toBe(false);
  });
});

describe('storeLineName', () => {
  const stores = [
    { id: 'a', name: 'Hotel' },
    { id: 'b', name: 'Seoul' },
  ];
  it('names the store the page works in', () => {
    expect(storeLineName({ kind: 'specific', storeId: 'b' }, stores, 'All stores')).toBe('Seoul');
  });
  it('says "all stores" for an org admin who has not picked one', () => {
    expect(storeLineName({ kind: 'all' }, stores, 'All stores')).toBe('All stores');
  });
  it('is absent for someone with no store, or a store not in the session', () => {
    expect(storeLineName({ kind: 'none' }, [], 'All stores')).toBeNull();
    expect(storeLineName({ kind: 'specific', storeId: 'z' }, stores, 'All stores')).toBeNull();
  });
});
