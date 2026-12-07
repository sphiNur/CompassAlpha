import { describe, expect, it } from 'bun:test';
import {
  isDay,
  isNextPath,
  parentOf,
  parsePath,
  pathOf,
  routeOfStart,
  storeOf,
  withStore,
  type NextRoute,
} from '../routes';

// Roadmap P2-03: every screen of the new interface has an address.

const S = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const S2 = '11111111-2222-4333-8444-555555555555';
const R = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const D = '2026-12-03';

const ALL: NextRoute[] = [
  { name: 'home' },
  { name: 'today' },
  { name: 'order', storeId: S },
  { name: 'orderSearch', storeId: S },
  { name: 'receive', storeId: S },
  { name: 'receive', storeId: S, runId: R },
  { name: 'receiveHistory', storeId: S },
  { name: 'dayclose', storeId: S, date: D },
  { name: 'attendance', storeId: S, date: D },
  { name: 'approve' },
  { name: 'approveStore', storeId: S, date: D },
  { name: 'buy' },
  { name: 'buyHistory' },
  { name: 'buyRun', runId: R },
  { name: 'handin', runId: R },
  { name: 'close', runId: R },
  { name: 'close', runId: R, objectionStoreId: S },
  { name: 'reports' },
  { name: 'reportDaily', date: D },
  { name: 'reportExceptions', date: D },
  { name: 'reportHistory' },
  { name: 'overview' },
  { name: 'admin', rest: '' },
  { name: 'admin', rest: 'stores/abc' },
  { name: 'more' },
  { name: 'me' },
  { name: 'meSync' },
];

const read = (address: string): NextRoute | null => {
  const [pathname, search = ''] = address.split('?');
  return parsePath(pathname!, search);
};

describe('addresses', () => {
  it('every screen’s address reads back as that screen', () => {
    for (const route of ALL) expect(read(pathOf(route))).toEqual(route);
  });

  it('they are the ones in the design', () => {
    expect(pathOf({ name: 'home' })).toBe('/n');
    expect(pathOf({ name: 'order', storeId: S })).toBe(`/n/s/${S}/order`);
    expect(pathOf({ name: 'receive', storeId: S, runId: R })).toBe(`/n/s/${S}/receive?run=${R}`);
    expect(pathOf({ name: 'approveStore', storeId: S, date: D })).toBe(`/n/approve/${S}/${D}`);
    expect(pathOf({ name: 'handin', runId: R })).toBe(`/n/buy/${R}/handin`);
    expect(pathOf({ name: 'reportDaily', date: D })).toBe(`/n/reports/daily/${D}`);
    expect(pathOf({ name: 'meSync' })).toBe('/n/me/sync');
  });

  it('no two screens share an address', () => {
    const seen = new Set(ALL.map(pathOf));
    expect(seen.size).toBe(ALL.length);
  });

  it('a trailing slash and an upper-case id are the same screen', () => {
    expect(read('/n/')).toEqual({ name: 'home' });
    expect(read('/n/today/')).toEqual({ name: 'today' });
    expect(read(`/n/s/${S.toUpperCase()}/order`)).toEqual({ name: 'order', storeId: S });
  });

  it('what is not an address of the new interface is not read', () => {
    for (const address of ['/', '/order', '/approve', '/nope', '/n2/today', '/next']) {
      expect(isNextPath(address)).toBe(false);
      expect(read(address)).toBeNull();
    }
    expect(isNextPath('/n')).toBe(true);
    expect(isNextPath('/n/anything')).toBe(true);
  });

  it('a mistyped address, a bad id or a day that does not exist names no screen', () => {
    for (const address of [
      '/n/nowhere',
      '/n/today/more',
      '/n/s/store-1/order',
      `/n/s/${S}`,
      `/n/s/${S}/order/search/again`,
      `/n/s/${S}/dayclose/2026-02-30`,
      `/n/s/${S}/dayclose`,
      `/n/approve/${S}`,
      `/n/approve/${S}/yesterday`,
      '/n/buy/not-a-run',
      `/n/buy/${R}/handout`,
      '/n/close',
      '/n/close/x',
      '/n/reports/daily',
      '/n/reports/daily/2026-13-01',
      '/n/reports/weekly/2026-12-03',
      '/n/me/sync/now',
    ]) {
      expect(read(address)).toBeNull();
    }
  });

  it('a query that is not an id is dropped, not refused', () => {
    expect(read(`/n/s/${S}/receive?run=tonight`)).toEqual({ name: 'receive', storeId: S });
    expect(read(`/n/close/${R}?store=`)).toEqual({ name: 'close', runId: R });
    // Other queries (Telegram adds its own) do not matter.
    expect(read(`/n/today?tgWebAppStartParam=x`)).toEqual({ name: 'today' });
  });

  it('isDay', () => {
    expect(isDay('2026-12-03')).toBe(true);
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay('2026-02-29')).toBe(false);
    expect(isDay('2026-12-3')).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });
});

describe('the store of a screen', () => {
  it('storeOf', () => {
    expect(storeOf({ name: 'order', storeId: S })).toBe(S);
    expect(storeOf({ name: 'approveStore', storeId: S, date: D })).toBe(S);
    expect(storeOf({ name: 'today' })).toBeNull();
    expect(storeOf({ name: 'buyRun', runId: R })).toBeNull();
  });

  it('withStore keeps the screen and the day; a run is another store’s no more', () => {
    expect(withStore({ name: 'order', storeId: S }, S2)).toEqual({ name: 'order', storeId: S2 });
    expect(withStore({ name: 'dayclose', storeId: S, date: D }, S2)).toEqual({
      name: 'dayclose',
      storeId: S2,
      date: D,
    });
    expect(withStore({ name: 'receive', storeId: S, runId: R }, S2)).toEqual({
      name: 'receive',
      storeId: S2,
    });
    expect(withStore({ name: 'today' }, S2)).toEqual({ name: 'today' });
  });
});

describe('start parameters', () => {
  const today = (storeId: string) => (storeId === S ? D : '2026-12-02');

  it('each kind opens its screen; "today" is the store’s business day', () => {
    expect(routeOfStart({ kind: 'approve', storeId: S }, today)).toEqual({
      name: 'approveStore',
      storeId: S,
      date: D,
    });
    // A store whose day has not started yet is still on yesterday.
    expect(routeOfStart({ kind: 'dayclose', storeId: S2 }, today)).toEqual({
      name: 'dayclose',
      storeId: S2,
      date: '2026-12-02',
    });
    expect(routeOfStart({ kind: 'receive', storeId: S }, today)).toEqual({
      name: 'receive',
      storeId: S,
    });
    expect(routeOfStart({ kind: 'close', runId: R }, today)).toEqual({ name: 'close', runId: R });
    expect(routeOfStart({ kind: 'objection', runId: R, storeId: S }, today)).toEqual({
      name: 'close',
      runId: R,
      objectionStoreId: S,
    });
    expect(routeOfStart({ kind: 'daily', date: D }, today)).toEqual({
      name: 'reportDaily',
      date: D,
    });
  });
});

describe('Back', () => {
  it('goes one step up, whatever was on screen before', () => {
    expect(parentOf({ name: 'orderSearch', storeId: S })).toEqual({ name: 'order', storeId: S });
    expect(parentOf({ name: 'handin', runId: R })).toEqual({ name: 'buyRun', runId: R });
    expect(parentOf({ name: 'buyRun', runId: R })).toEqual({ name: 'buy' });
    expect(parentOf({ name: 'approveStore', storeId: S, date: D })).toEqual({ name: 'approve' });
    expect(parentOf({ name: 'meSync' })).toEqual({ name: 'me' });
    expect(parentOf({ name: 'admin', rest: 'stores/abc' })).toEqual({ name: 'admin', rest: '' });
  });

  it('the top of a bar item has none', () => {
    for (const route of [
      { name: 'today' },
      { name: 'order', storeId: S },
      { name: 'receive', storeId: S },
      { name: 'approve' },
      { name: 'buy' },
      { name: 'reports' },
      { name: 'admin', rest: '' },
      { name: 'more' },
      { name: 'me' },
    ] as NextRoute[]) {
      expect(parentOf(route)).toBeNull();
    }
  });

  it('never leads to itself, and ends', () => {
    for (const route of ALL) {
      let at: NextRoute | null = route;
      for (let steps = 0; at; steps++) {
        expect(steps).toBeLessThan(5);
        at = parentOf(at);
      }
    }
  });
});
