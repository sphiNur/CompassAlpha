import { describe, expect, test } from 'bun:test';
import { defaultReportStore } from '../reportStore';

// CMP-HIS-1 (2026-10-31): History and Finance follow the top bar's store.
describe('defaultReportStore', () => {
  const stores = [{ id: 'central' }, { id: 'north' }];

  test('the store picked in the top bar', () => {
    expect(defaultReportStore({ kind: 'specific', storeId: 'north' }, stores)).toBe('north');
  });

  test('all stores only when "all stores" is picked or there is no store', () => {
    expect(defaultReportStore({ kind: 'all' }, stores)).toBe('');
    expect(defaultReportStore({ kind: 'none' }, stores)).toBe('');
  });

  test('a store the reader may not see the report for falls back to all', () => {
    // The server refuses a storeId outside the reader's report stores.
    expect(defaultReportStore({ kind: 'specific', storeId: 'other' }, stores)).toBe('');
    expect(defaultReportStore({ kind: 'specific', storeId: 'north' }, undefined)).toBe('');
  });

  // 2026-12: History, for a reader of several stores.
  test('History: a reader of several stores starts on all of them', () => {
    const several = { allWhenSeveral: true };
    expect(defaultReportStore({ kind: 'specific', storeId: 'north' }, stores, several)).toBe('');
  });

  test('History: a reader of one store still starts on it', () => {
    const several = { allWhenSeveral: true };
    const one = [{ id: 'north' }];
    expect(defaultReportStore({ kind: 'specific', storeId: 'north' }, one, several)).toBe('north');
    // And Finance, which does not ask for it, is as before.
    expect(defaultReportStore({ kind: 'specific', storeId: 'north' }, stores)).toBe('north');
  });
});
