import { describe, expect, it } from 'bun:test';
import { BUILTIN_ROLES } from '../../../../../../packages/db/src/seed-data';
import {
  BAR_MAX,
  barFor,
  barKeyOf,
  canOpen,
  firstScreen,
  litBarKey,
  moreFor,
  upFrom,
  type Who,
} from '../access';
import type { NextRoute } from '../routes';

// Roadmap P2-03: the bottom bar and what a person may open, from
// permissions. The built-in roles' own permission lists are used, so a
// change to a role shows here.

const A = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const B = '11111111-2222-4333-8444-555555555555';
const ELSEWHERE = '99999999-2222-4333-8444-555555555555';
const R = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const keysOf = (slug: string): string[] => {
  const role = BUILTIN_ROLES.find((r) => r.slug === slug);
  if (!role) throw new Error(`no built-in role ${slug}`);
  return [...role.permissions];
};
/** Someone holding `slug` in each of `stores`. */
const person = (slug: string, stores: string[] = [A]): Who => ({
  permissions: keysOf(slug),
  storePermissions: Object.fromEntries(stores.map((id) => [id, keysOf(slug)])),
  stores: stores.map((id) => ({ id })),
});
const keys = (who: Who, storeId: string | null = A) => barFor(who, storeId).map((i) => i.key);

describe('the bottom bar of each built-in role', () => {
  it('store staff: Order, Receive, Me', () => {
    expect(keys(person('staff'))).toEqual(['order', 'receive', 'me']);
  });

  it('a store manager: Today, Order, Receive, More', () => {
    expect(keys(person('manager'))).toEqual(['today', 'order', 'receive', 'more']);
  });

  it('a cashier: Today, Me', () => {
    expect(keys(person('cashier'))).toEqual(['today', 'me']);
  });

  it('a buyer: Buying, History, Me', () => {
    expect(keys(person('purchaser', [A, B]))).toEqual(['buy', 'buyHistory', 'me']);
  });

  it('the organisation’s lead: Today, Review, Buying, Reports, Admin', () => {
    for (const slug of ['admin', 'super_admin']) {
      expect(keys(person(slug, [A, B]))).toEqual(['today', 'approve', 'buy', 'reports', 'admin']);
    }
  });

  it('every bar has two to five items, and its first is the first screen', () => {
    for (const role of BUILTIN_ROLES) {
      const who = person(role.slug, [A, B]);
      const bar = barFor(who, A);
      expect(bar.length).toBeGreaterThanOrEqual(2);
      expect(bar.length).toBeLessThanOrEqual(BAR_MAX);
      expect(firstScreen(who, A)).toEqual(bar[0]!.route);
      // Whatever the bar offers can be opened.
      for (const item of bar) expect(canOpen(who, item.route)).toBe(true);
    }
  });
});

describe('a person with several kinds of work', () => {
  const managerAndBuyer: Who = {
    permissions: [...new Set([...keysOf('manager'), ...keysOf('purchaser')])],
    storePermissions: { [A]: [...keysOf('manager'), ...keysOf('purchaser')] },
    stores: [{ id: A }],
  };

  it('takes the first four in the order of need; the rest are on More', () => {
    expect(keys(managerAndBuyer)).toEqual(['today', 'order', 'buy', 'receive', 'more']);
    expect(moreFor(managerAndBuyer, A).map((i) => i.key)).toEqual(['buyHistory', 'me']);
  });

  it('someone who reviews for two stores has Review in the bar', () => {
    expect(keys(person('manager', [A, B]))).toEqual([
      'today',
      'order',
      'approve',
      'receive',
      'more',
    ]);
  });

  it('More always leads to Me', () => {
    expect(moreFor(person('manager'), A).map((i) => i.key)).toEqual(['me']);
    expect(moreFor(person('admin', [A]), A)).toEqual([]);
  });

  it('nobody with no store and no permission is left without a bar', () => {
    expect(keys({ permissions: [], stores: [] }, null)).toEqual(['me']);
  });

  it('a store’s items need a store, and a permission in that store', () => {
    const onlyInA: Who = {
      permissions: keysOf('staff'),
      storePermissions: { [A]: keysOf('staff'), [B]: [] },
      stores: [{ id: A }, { id: B }],
    };
    expect(keys(onlyInA, A)).toEqual(['order', 'receive', 'me']);
    expect(keys(onlyInA, B)).toEqual(['me']);
    expect(keys(onlyInA, null)).toEqual(['me']);
  });
});

describe('canOpen', () => {
  const staff = person('staff');
  const manager = person('manager');
  const buyer = person('purchaser');
  const lead = person('admin', [A, B]);
  const order = (storeId: string): NextRoute => ({ name: 'order', storeId });

  it('a store’s screen: only in one’s own store', () => {
    expect(canOpen(staff, order(A))).toBe(true);
    expect(canOpen(staff, order(ELSEWHERE))).toBe(false);
    expect(canOpen(lead, order(B))).toBe(true);
    expect(canOpen(lead, order(ELSEWHERE))).toBe(false);
    expect(canOpen(buyer, order(A))).toBe(false);
  });

  it('each kind of work opens its own screens', () => {
    expect(canOpen(staff, { name: 'today' })).toBe(false);
    expect(canOpen(manager, { name: 'today' })).toBe(true);
    expect(canOpen(manager, { name: 'approveStore', storeId: A, date: '2026-12-03' })).toBe(true);
    expect(canOpen(staff, { name: 'approve' })).toBe(false);
    expect(canOpen(buyer, { name: 'buyRun', runId: R })).toBe(true);
    expect(canOpen(staff, { name: 'buy' })).toBe(false);
    expect(canOpen(buyer, { name: 'close', runId: R })).toBe(false);
    expect(canOpen(lead, { name: 'close', runId: R })).toBe(true);
    expect(canOpen(manager, { name: 'reports' })).toBe(false);
    expect(canOpen(manager, { name: 'admin', rest: '' })).toBe(true);
    expect(canOpen(staff, { name: 'admin', rest: '' })).toBe(false);
  });

  it('Me is everyone’s', () => {
    for (const who of [staff, manager, buyer, lead, { permissions: [], stores: [] }]) {
      expect(canOpen(who, { name: 'me' })).toBe(true);
      expect(canOpen(who, { name: 'meSync' })).toBe(true);
    }
  });

  it('a session from an old build (no per-store list) falls back to the flat list', () => {
    const old: Who = { permissions: keysOf('staff'), stores: [{ id: A }] };
    expect(canOpen(old, order(A))).toBe(true);
    expect(canOpen(old, order(ELSEWHERE))).toBe(false);
  });
});

describe('barKeyOf', () => {
  it('a screen deeper in lights its bar item', () => {
    expect(barKeyOf({ name: 'orderSearch', storeId: A })).toBe('order');
    expect(barKeyOf({ name: 'approveStore', storeId: A, date: '2026-12-03' })).toBe('approve');
    expect(barKeyOf({ name: 'handin', runId: R })).toBe('buy');
    expect(barKeyOf({ name: 'meSync' })).toBe('me');
    expect(barKeyOf({ name: 'home' })).toBeNull();
  });
});

describe('the lit bar item and Back', () => {
  const staff = person('staff');
  const manager = person('manager');
  const lead = person('admin', [A, B]);
  const review: NextRoute = { name: 'approveStore', storeId: A, date: '2026-12-03' };

  it('a screen lights its own item', () => {
    expect(litBarKey(staff, A, { name: 'orderSearch', storeId: A })).toBe('order');
    expect(litBarKey(lead, A, review)).toBe('approve');
  });

  it('a page on More lights More, and Back leads there', () => {
    expect(litBarKey(manager, A, { name: 'me' })).toBe('more');
    expect(upFrom(manager, A, { name: 'me' })).toEqual({ name: 'more' });
    expect(upFrom(manager, A, { name: 'meSync' })).toEqual({ name: 'me' });
  });

  it('one store’s review, for a manager without Review in the bar: Today, and Back to Today', () => {
    expect(litBarKey(manager, A, review)).toBe('today');
    expect(upFrom(manager, A, review)).toEqual({ name: 'today' });
    // The lead has Review: one step up is the list of stores.
    expect(upFrom(lead, A, review)).toEqual({ name: 'approve' });
  });

  it('the top of a bar item has no Back', () => {
    expect(upFrom(staff, A, { name: 'order', storeId: A })).toBeNull();
    expect(upFrom(staff, A, { name: 'me' })).toBeNull();
    expect(upFrom(lead, A, { name: 'today' })).toBeNull();
  });

  it('a screen outside the bar and More: nothing lit, Back to the first screen', () => {
    // The lead opens Me from the picture in the first line.
    expect(litBarKey(lead, A, { name: 'me' })).toBeNull();
    expect(upFrom(lead, A, { name: 'me' })).toEqual({ name: 'today' });
    // From the list of changes not sent, one step up is Me all the same.
    expect(upFrom(lead, A, { name: 'meSync' })).toEqual({ name: 'me' });
    // And a store's order page from Today.
    expect(litBarKey(lead, A, { name: 'order', storeId: A })).toBeNull();
    expect(upFrom(lead, A, { name: 'order', storeId: A })).toEqual({ name: 'today' });
  });
});
