/**
 * The addresses of the new interface (roadmap P2-03). Every screen has
 * one, under `/n/`; the present interface uses none, so the two never
 * meet. A screen is named by a route object; `pathOf` writes its
 * address and `parsePath` reads one back, refusing what is not an id or
 * not a day. Nothing else in `next/` builds or reads an address by hand.
 */
import type { StartTarget } from '@compass/contracts/startParam';
import { NEXT_BASE } from '../../lib/shellChoice';

export { NEXT_BASE };

export type NextRoute =
  /** `/n`: sends each person to their first screen. */
  | { name: 'home' }
  | { name: 'today' }
  | { name: 'order'; storeId: string }
  | { name: 'orderSearch'; storeId: string }
  | { name: 'receive'; storeId: string; runId?: string }
  | { name: 'receiveHistory'; storeId: string }
  | { name: 'dayclose'; storeId: string; date: string }
  | { name: 'attendance'; storeId: string; date: string }
  | { name: 'approve' }
  | { name: 'approveStore'; storeId: string; date: string }
  | { name: 'buy' }
  | { name: 'buyHistory' }
  | { name: 'buyRun'; runId: string }
  | { name: 'handin'; runId: string }
  | { name: 'close'; runId: string; objectionStoreId?: string }
  | { name: 'reports' }
  | { name: 'reportDaily'; date: string }
  | { name: 'reportExceptions'; date: string }
  | { name: 'reportHistory' }
  | { name: 'overview' }
  /** The present admin pages inside the new frame; `rest` is theirs. */
  | { name: 'admin'; rest: string }
  | { name: 'more' }
  | { name: 'me' }
  | { name: 'meSync' };

export type RouteName = NextRoute['name'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (s: string | undefined): s is string => !!s && UUID_RE.test(s);

/** A calendar day that exists, "2026-12-03". */
export function isDay(s: string | undefined): s is string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const at = new Date(Date.UTC(y, mo - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d;
}

/** The address of a screen, with its query when it has one. */
export function pathOf(route: NextRoute): string {
  const b = NEXT_BASE;
  switch (route.name) {
    case 'home':
      return b;
    case 'today':
      return `${b}/today`;
    case 'order':
      return `${b}/s/${route.storeId}/order`;
    case 'orderSearch':
      return `${b}/s/${route.storeId}/order/search`;
    case 'receive':
      return `${b}/s/${route.storeId}/receive${route.runId ? `?run=${route.runId}` : ''}`;
    case 'receiveHistory':
      return `${b}/s/${route.storeId}/receive/history`;
    case 'dayclose':
      return `${b}/s/${route.storeId}/dayclose/${route.date}`;
    case 'attendance':
      return `${b}/s/${route.storeId}/attendance/${route.date}`;
    case 'approve':
      return `${b}/approve`;
    case 'approveStore':
      return `${b}/approve/${route.storeId}/${route.date}`;
    case 'buy':
      return `${b}/buy`;
    case 'buyHistory':
      return `${b}/buy/history`;
    case 'buyRun':
      return `${b}/buy/${route.runId}`;
    case 'handin':
      return `${b}/buy/${route.runId}/handin`;
    case 'close':
      return `${b}/close/${route.runId}${route.objectionStoreId ? `?store=${route.objectionStoreId}` : ''}`;
    case 'reports':
      return `${b}/reports`;
    case 'reportDaily':
      return `${b}/reports/daily/${route.date}`;
    case 'reportExceptions':
      return `${b}/reports/exceptions/${route.date}`;
    case 'reportHistory':
      return `${b}/reports/history`;
    case 'overview':
      return `${b}/overview`;
    case 'admin':
      return `${b}/admin${route.rest ? `/${route.rest}` : ''}`;
    case 'more':
      return `${b}/more`;
    case 'me':
      return `${b}/me`;
    case 'meSync':
      return `${b}/me/sync`;
  }
}

/** Is this address inside the new interface at all? */
export function isNextPath(pathname: string): boolean {
  return pathname === NEXT_BASE || pathname.startsWith(`${NEXT_BASE}/`);
}

/**
 * The screen an address names; null when it names none (a mistyped
 * address, an id that is not one, a day that does not exist). `search`
 * is the query, with or without its "?".
 */
export function parsePath(pathname: string, search = ''): NextRoute | null {
  if (!isNextPath(pathname)) return null;
  const parts = pathname
    .slice(NEXT_BASE.length)
    .split('/')
    .filter((p) => p !== '');
  const query = new URLSearchParams(search);
  const [a, b, c, d] = parts;
  const n = parts.length;
  if (n === 0) return { name: 'home' };
  if (a === 'admin') return { name: 'admin', rest: parts.slice(1).join('/') };
  if (n > 4) return null;
  if (a === 's') {
    if (!isId(b)) return null;
    const storeId = b.toLowerCase();
    if (c === 'order' && n === 3) return { name: 'order', storeId };
    if (c === 'order' && d === 'search' && n === 4) return { name: 'orderSearch', storeId };
    if (c === 'receive' && n === 3) {
      const run = query.get('run') ?? undefined;
      return isId(run)
        ? { name: 'receive', storeId, runId: run.toLowerCase() }
        : { name: 'receive', storeId };
    }
    if (c === 'receive' && d === 'history' && n === 4) return { name: 'receiveHistory', storeId };
    if (c === 'dayclose' && isDay(d) && n === 4) return { name: 'dayclose', storeId, date: d };
    if (c === 'attendance' && isDay(d) && n === 4) return { name: 'attendance', storeId, date: d };
    return null;
  }
  if (a === 'approve') {
    if (n === 1) return { name: 'approve' };
    if (n === 3 && isId(b) && isDay(c)) {
      return { name: 'approveStore', storeId: b.toLowerCase(), date: c };
    }
    return null;
  }
  if (a === 'buy') {
    if (n === 1) return { name: 'buy' };
    if (n === 2 && b === 'history') return { name: 'buyHistory' };
    if (n === 2 && isId(b)) return { name: 'buyRun', runId: b.toLowerCase() };
    if (n === 3 && isId(b) && c === 'handin') return { name: 'handin', runId: b.toLowerCase() };
    return null;
  }
  if (a === 'close') {
    if (n !== 2 || !isId(b)) return null;
    const store = query.get('store') ?? undefined;
    return isId(store)
      ? { name: 'close', runId: b.toLowerCase(), objectionStoreId: store.toLowerCase() }
      : { name: 'close', runId: b.toLowerCase() };
  }
  if (a === 'reports') {
    if (n === 1) return { name: 'reports' };
    if (n === 2 && b === 'history') return { name: 'reportHistory' };
    if (n === 3 && b === 'daily' && isDay(c)) return { name: 'reportDaily', date: c };
    if (n === 3 && b === 'exceptions' && isDay(c)) return { name: 'reportExceptions', date: c };
    return null;
  }
  if (a === 'me') {
    if (n === 1) return { name: 'me' };
    if (n === 2 && b === 'sync') return { name: 'meSync' };
    return null;
  }
  if (n !== 1) return null;
  if (a === 'today') return { name: 'today' };
  if (a === 'overview') return { name: 'overview' };
  if (a === 'more') return { name: 'more' };
  return null;
}

/** The store a screen is about; null for a screen of every store or of none. */
export function storeOf(route: NextRoute): string | null {
  return 'storeId' in route ? route.storeId : null;
}

/** The same screen for another store, where the screen is a store's. */
export function withStore(route: NextRoute, storeId: string): NextRoute {
  switch (route.name) {
    case 'order':
    case 'orderSearch':
    case 'receiveHistory':
      return { name: route.name, storeId };
    // Another store's delivery is another run's: the run is dropped.
    case 'receive':
      return { name: 'receive', storeId };
    case 'dayclose':
    case 'attendance':
    case 'approveStore':
      return { name: route.name, storeId, date: route.date };
    default:
      return route;
  }
}

/**
 * The screen a start parameter opens (@compass/contracts/startParam).
 * `today` gives a store's business day: a link says "today's orders",
 * and which day that is depends on when it is opened.
 */
export function routeOfStart(target: StartTarget, today: (storeId: string) => string): NextRoute {
  switch (target.kind) {
    case 'approve':
      return { name: 'approveStore', storeId: target.storeId, date: today(target.storeId) };
    case 'receive':
      return { name: 'receive', storeId: target.storeId };
    case 'dayclose':
      return { name: 'dayclose', storeId: target.storeId, date: today(target.storeId) };
    case 'close':
      return { name: 'close', runId: target.runId };
    case 'objection':
      return { name: 'close', runId: target.runId, objectionStoreId: target.storeId };
    case 'daily':
      return { name: 'reportDaily', date: target.date };
  }
}

/**
 * The screen one step up, for Back: a link from a notification opens a
 * screen with nothing behind it, so Back cannot be "the screen before".
 * Null for a screen that is the top of its bar item.
 */
export function parentOf(route: NextRoute): NextRoute | null {
  switch (route.name) {
    case 'orderSearch':
      return { name: 'order', storeId: route.storeId };
    case 'receiveHistory':
      return { name: 'receive', storeId: route.storeId };
    case 'dayclose':
    case 'attendance':
      return { name: 'today' };
    case 'approveStore':
      return { name: 'approve' };
    case 'buyRun':
      return { name: 'buy' };
    case 'handin':
      return { name: 'buyRun', runId: route.runId };
    case 'close':
      return { name: 'today' };
    case 'reportDaily':
    case 'reportExceptions':
    case 'reportHistory':
    case 'overview':
      return { name: 'reports' };
    case 'admin':
      return route.rest ? { name: 'admin', rest: '' } : null;
    case 'meSync':
      return { name: 'me' };
    default:
      return null;
  }
}
