/**
 * Who sees what in the new interface (roadmap P2-03): the bottom bar of
 * each person, and whether they may open a given address. Both follow
 * from permissions, never from the name of a role.
 *
 * The server decides what a person may read and do. This only keeps the
 * interface from offering a screen the server would refuse, and sends
 * someone who follows an old link back to their own first screen.
 */
import { parentOf, type NextRoute, type RouteName } from './routes';

/** The part of the session these rules read. */
export interface Who {
  permissions: readonly string[];
  /** Permission keys per store; a session from an old build has none. */
  storePermissions?: Record<string, readonly string[]>;
  stores: ReadonlyArray<{ id: string }>;
}

export type BarKey =
  | 'today'
  | 'order'
  | 'approve'
  | 'buy'
  | 'receive'
  | 'buyHistory'
  | 'reports'
  | 'admin'
  | 'more'
  | 'me';

export interface BarItem {
  key: BarKey;
  route: NextRoute;
}

/** At most this many items; the rest are on the More page. */
export const BAR_MAX = 5;

const has = (who: Who, key: string) => who.permissions.includes(key);

/** Holds `key` in that store (or, for an old session, anywhere). */
function hasAt(who: Who, storeId: string, key: string): boolean {
  if (!who.stores.some((s) => s.id === storeId)) return false;
  const perStore = who.storePermissions?.[storeId];
  return perStore ? perStore.includes(key) : has(who, key);
}

/** Runs the organisation: every store, the catalog, the people. */
export const leads = (who: Who): boolean => has(who, 'org.admin');

/** In how many of their stores they review orders. */
function approvesIn(who: Who): number {
  return who.stores.filter((s) => hasAt(who, s.id, 'order.approve')).length;
}

/** Has a "Today": someone with things to do beyond ordering and receiving. */
function hasToday(who: Who): boolean {
  return leads(who) || has(who, 'order.approve') || has(who, 'settlement.record');
}

/**
 * Everything a person can reach from the bar, most needed first: Today,
 * Order, Review, Buying, Receiving, then the rest. `storeId` is the
 * store they are working in (null: none).
 */
function destinations(who: Who, storeId: string | null): BarItem[] {
  if (leads(who)) {
    // Ordering and receiving for a store are opened from Today, store by
    // store; settings are behind the picture in the first line.
    return [
      { key: 'today', route: { name: 'today' } },
      { key: 'approve', route: { name: 'approve' } },
      { key: 'buy', route: { name: 'buy' } },
      { key: 'reports', route: { name: 'reports' } },
      { key: 'admin', route: { name: 'admin', rest: '' } },
    ];
  }
  const out: BarItem[] = [];
  if (hasToday(who)) out.push({ key: 'today', route: { name: 'today' } });
  if (storeId && hasAt(who, storeId, 'order.draft')) {
    out.push({ key: 'order', route: { name: 'order', storeId } });
  }
  // A manager of one store reviews from Today's first card.
  if (approvesIn(who) >= 2) out.push({ key: 'approve', route: { name: 'approve' } });
  if (has(who, 'run.purchase')) out.push({ key: 'buy', route: { name: 'buy' } });
  if (storeId && hasAt(who, storeId, 'delivery.confirm')) {
    out.push({ key: 'receive', route: { name: 'receive', storeId } });
  }
  if (has(who, 'run.purchase')) out.push({ key: 'buyHistory', route: { name: 'buyHistory' } });
  return out;
}

/** Has pages of their own beyond the bar (their store's people, records). */
function managesSomething(who: Who): boolean {
  return has(who, 'order.approve') || has(who, 'users.manage') || has(who, 'attendance.manage');
}

/**
 * The bottom bar: three to five items, each with its word. The last is
 * "Me", or "More" for someone with more pages than fit; an organisation's
 * lead has five of their own.
 */
export function barFor(who: Who, storeId: string | null): BarItem[] {
  const all = destinations(who, storeId);
  if (leads(who)) return all;
  const room = BAR_MAX - 1;
  const more = all.length > room || managesSomething(who);
  const shown = all.slice(0, room);
  return [
    ...shown,
    more ? { key: 'more', route: { name: 'more' } } : { key: 'me', route: { name: 'me' } },
  ];
}

/** What the More page lists: what the bar had no room for, then Me. */
export function moreFor(who: Who, storeId: string | null): BarItem[] {
  if (leads(who)) return [];
  const overflow = destinations(who, storeId).slice(BAR_MAX - 1);
  return [...overflow, { key: 'me', route: { name: 'me' } }];
}

/** The first screen: the bar's first item. */
export function firstScreen(who: Who, storeId: string | null): NextRoute {
  return barFor(who, storeId)[0]!.route;
}

type Need = (who: Who, route: NextRoute) => boolean;
const atStore =
  (key: string): Need =>
  (who, route) =>
    'storeId' in route &&
    (leads(who) ? who.stores.some((s) => s.id === route.storeId) : hasAt(who, route.storeId, key));

/** What each screen asks of the person opening it. */
const NEEDS: { [K in RouteName]: Need } = {
  home: () => true,
  me: () => true,
  meSync: () => true,
  more: (who) => !leads(who),
  today: hasToday,
  order: atStore('order.draft'),
  orderSearch: atStore('order.draft'),
  receive: atStore('delivery.confirm'),
  receiveHistory: atStore('delivery.confirm'),
  dayclose: atStore('settlement.record'),
  attendance: atStore('attendance.manage'),
  approve: (who) => leads(who) || has(who, 'order.approve'),
  approveStore: atStore('order.approve'),
  buy: (who) => has(who, 'run.purchase'),
  buyHistory: (who) => has(who, 'run.purchase'),
  buyRun: (who) => has(who, 'run.purchase'),
  handin: (who) => has(who, 'run.purchase'),
  // Checking and closing a purchase, and the reports across stores, are
  // the lead's until the screens say otherwise (phase 4).
  close: leads,
  reports: leads,
  reportDaily: leads,
  reportExceptions: leads,
  reportHistory: leads,
  overview: leads,
  admin: (who) => has(who, 'users.manage'),
};

/** May this person open this screen? */
export function canOpen(who: Who, route: NextRoute): boolean {
  return NEEDS[route.name](who, route);
}

/** The bar item a screen belongs to, so the bar can show where one is. */
export function barKeyOf(route: NextRoute): BarKey | null {
  switch (route.name) {
    case 'today':
    case 'dayclose':
    case 'attendance':
      return 'today';
    case 'order':
    case 'orderSearch':
      return 'order';
    case 'receive':
    case 'receiveHistory':
      return 'receive';
    case 'approve':
    case 'approveStore':
      return 'approve';
    case 'buy':
    case 'buyRun':
    case 'handin':
    case 'close':
      return 'buy';
    case 'buyHistory':
      return 'buyHistory';
    case 'reports':
    case 'reportDaily':
    case 'reportExceptions':
    case 'reportHistory':
    case 'overview':
      return 'reports';
    case 'admin':
      return 'admin';
    case 'more':
      return 'more';
    case 'me':
    case 'meSync':
      return 'me';
    case 'home':
      return null;
  }
}

/** Where a person finds an item: in their bar, on their More page, or nowhere. */
function placeOf(who: Who, storeId: string | null, key: BarKey | null): 'bar' | 'more' | null {
  if (!key) return null;
  if (barFor(who, storeId).some((item) => item.key === key)) return 'bar';
  return moreFor(who, storeId).some((item) => item.key === key) ? 'more' : null;
}

/**
 * The bar item to light for a screen: its own; More for a page listed
 * there; and for one store's orders to review, opened from Today by a
 * manager whose bar has no Review, Today.
 */
export function litBarKey(who: Who, storeId: string | null, route: NextRoute): BarKey | null {
  const key = barKeyOf(route);
  const place = placeOf(who, storeId, key);
  if (place === 'bar') return key;
  if (place === 'more') return 'more';
  return key === 'approve' && placeOf(who, storeId, 'today') === 'bar' ? 'today' : null;
}

/**
 * Where Back leads from a screen; null at the top of a bar item. One
 * step up where the person has that screen in their bar or on More;
 * from a page on More, More; from anywhere else, their first screen.
 */
export function upFrom(who: Who, storeId: string | null, route: NextRoute): NextRoute | null {
  const parent = parentOf(route);
  if (parent) {
    // Me is one tap from every screen (the picture on the first line),
    // whether or not the person's bar or More has it.
    if (parent.name === 'me') return parent;
    const reachable = canOpen(who, parent) && placeOf(who, storeId, barKeyOf(parent)) !== null;
    return reachable ? parent : firstScreen(who, storeId);
  }
  const place = placeOf(who, storeId, barKeyOf(route));
  if (place === 'bar') return null;
  return place === 'more' ? { name: 'more' } : firstScreen(who, storeId);
}
