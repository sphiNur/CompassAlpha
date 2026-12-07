/**
 * What the two browser smokes share: the target URL, the signed-in session
 * they fake, the Telegram SDK stub, tRPC stubs, the catch-all that fails a
 * smoke on a call nobody stubbed, and the report. Each smoke keeps only its
 * own flow and data.
 *
 * Review OPS-25 (2026-11): each smoke used to carry its own copy, and the
 * copies drifted. The shallow smoke's session never got `org.admin` when the
 * deep one did (#199), and only the deep smoke failed on an unstubbed call;
 * in the shallow one such a call reached the live API with the fake token.
 *
 * The smokes run under `node --experimental-strip-types` (deploy.ts): this
 * file uses only erasable TypeScript, and they import it with its `.ts`
 * extension. Stub data is typed against the API's outputs, so `pnpm
 * type-check` fails when a procedure's output changes under a stub.
 */
import {
  chromium,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  type Request,
} from 'playwright';
import { lookup } from 'node:dns/promises';
import type { RouterOutputs } from '../../apps/api/src/trpc/outputs.ts';
import { BUILTIN_ROLES } from '../../packages/db/src/seed-data.ts';

/** COMPASS_BASE without a trailing slash; exits 2 when it is not set. */
export function smokeBase(): string {
  const raw = process.env.COMPASS_BASE;
  if (!raw) {
    console.error(
      '✖ COMPASS_BASE is required (e.g. https://<tunnel>.trycloudflare.com or http://localhost:3000)',
    );
    process.exit(2);
  }
  return raw.replace(/\/$/, '');
}

export const HEADLESS = process.env.HEADLESS !== '0';

/**
 * The smokes find things by `data-testid` (or by role and structure where
 * the page has no id to give), never by the words on the screen: a change
 * of copy, of language or of the bar's items is not a failed deploy
 * (roadmap P2-01, 2026-12).
 */
export const PRIMARY_NAV_SELECTOR = '[data-testid="primary-nav"]';

/** One element by its test id. */
export const tid = (id: string): string => `[data-testid="${id}"]`;

/**
 * Opens a bottom-nav tab by its key (`data-testid="nav-<key>"`). With more
 * than five tabs the bar holds four and More (2026-11-14); a tab that is
 * not in the bar is opened from the More sheet.
 */
/**
 * Owner 2026-11-23 (apps/web/src/app/shell/tabGroups.ts): Receiving and
 * History share a bar item with Order and Buying when the role sees both;
 * the page then switches between them (data-testid="group-<tab>").
 */
const GROUP_LEAD: Record<string, string> = { confirm: 'order', history: 'run' };

export async function clickNavTab(page: Page, key: string): Promise<void> {
  const inBar = page.locator(`${PRIMARY_NAV_SELECTOR} [data-testid="nav-${key}"]`);
  if ((await inBar.count()) > 0) {
    await inBar.click();
    return;
  }
  const lead = GROUP_LEAD[key];
  if (
    lead &&
    (await page.locator(`${PRIMARY_NAV_SELECTOR} [data-testid="nav-${lead}"]`).count()) > 0
  ) {
    await page.click(`${PRIMARY_NAV_SELECTOR} [data-testid="nav-${lead}"]`);
    await page.click(`[data-testid="group-${key}"]`);
    return;
  }
  // Owner 2026-11-17: More is a page; Admin is drawn on it, the other
  // tabs the bar has no room for are rows at its top.
  await page.click(`${PRIMARY_NAV_SELECTOR} [data-testid="nav-more"]`);
  if (key === 'admin' || key === 'more') return;
  await page.click(`[data-testid="more-nav-list"] [data-testid="nav-${key}"]`);
}

export interface Check {
  name: string;
  pass: boolean;
  detail?: string;
}

/** Collects checks; `finish` prints them and exits 1 when any failed. */
export function createReport() {
  const results: Check[] = [];
  return {
    results,
    record(name: string, pass: boolean, detail?: string): void {
      results.push({ name, pass, ...(detail !== undefined ? { detail } : {}) });
    },
    finish(): void {
      const passed = results.filter((r) => r.pass).length;
      const failed = results.filter((r) => !r.pass);
      for (const r of results) {
        const tag = r.pass ? '\x1b[32m PASS \x1b[0m' : '\x1b[31m FAIL \x1b[0m';
        const detail = r.detail ? `\x1b[2m — ${r.detail}\x1b[0m` : '';
        console.log(`${tag} ${r.name}${detail}`);
      }
      console.log(
        `\n${passed} / ${results.length} passed — ${failed.length} failure${failed.length === 1 ? '' : 's'}.`,
      );
      if (failed.length > 0) process.exit(1);
    },
  };
}

/**
 * Chrome's flags for SMOKE_IPV4=1: reach the target over IPv4, without QUIC.
 * On a machine with no IPv6 route, Chrome's IPv6 and HTTP/3 attempts to
 * Cloudflare failed (ERR_QUIC_PROTOCOL_ERROR, then ERR_CONNECTION_RESET)
 * while curl and fetch fell back to IPv4: the server smoke passed and the
 * deep smoke could not open the page (2026-11-12). Off by default.
 */
export async function smokeChromeArgs(
  env: Record<string, string | undefined> = process.env,
  resolve4: (host: string) => Promise<string> = async (host) =>
    (await lookup(host, { family: 4 })).address,
): Promise<string[]> {
  if (env.SMOKE_IPV4 !== '1' || !env.COMPASS_BASE) return [];
  const host = new URL(env.COMPASS_BASE).hostname;
  return ['--disable-quic', `--host-resolver-rules=MAP ${host} ${await resolve4(host)}`];
}

/** PLAYWRIGHT_CHANNEL=chrome uses the installed Google Chrome instead of
 *  Playwright's bundled build (e.g. on an OS Playwright has no build for);
 *  SMOKE_IPV4=1 adds smokeChromeArgs. */
export async function launchSmoke(
  options: BrowserContextOptions,
): Promise<{ browser: Browser; context: BrowserContext }> {
  const browser = await chromium.launch({
    headless: HEADLESS,
    ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
    args: await smokeChromeArgs(),
  });
  return { browser, context: await browser.newContext(options) };
}

// ---------------------------------------------------------------------------
// The fake sign-in
// ---------------------------------------------------------------------------

/**
 * The language the smokes run in. Nothing they check depends on it: run
 * them with SMOKE_LOCALE=ru (uz, zh) to see that for yourself.
 */
const LOCALE = (process.env.SMOKE_LOCALE ?? 'en') as 'en' | 'zh' | 'ru' | 'uz';

export const fakeUser = {
  id: 123456789,
  first_name: 'Smoke',
  username: 'smoke',
  language_code: LOCALE,
};

const PERMISSIONS = [
  'order.draft',
  'order.submit',
  'order.approve',
  'order.claim',
  'run.create',
  'run.purchase',
  'prices.view',
  'settlement.record',
  'delivery.dispatch',
  'delivery.confirm',
  'users.manage',
  // A real super admin holds org.admin; without it the Admin home lists
  // only Stores and Operations (#197), as it does for a store manager.
  'org.admin',
  'system.logs.view',
];

type Session = RouterOutputs['auth']['me'];

/** A super admin of one store, as auth.telegramLogin and auth.me return it. */
export const fakeSession: Session = {
  user: {
    id: 'u-smoke',
    displayName: 'Smoke',
    displayNameLocked: true,
    avatarUrl: null,
    locale: LOCALE,
    secondaryLocale: null,
    tgUsername: 'smoke',
  },
  member: {
    memberId: 'mem-smoke',
    orgId: 'org-default',
    orgSlug: 'default',
    orgName: 'Default Org',
    status: 'active',
    currency: 'UZS',
    taxRatePct: '0.00',
    pricesIncludeTax: true,
  },
  // Review OPS-25: typing the stubs showed these four had been missing
  // since the session gained them.
  memberships: [
    {
      orgId: 'org-default',
      orgSlug: 'default',
      orgName: 'Default Org',
      memberId: 'mem-smoke',
      status: 'active',
      joinedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  isPlatformAdmin: false,
  subscription: {
    planCode: 'standard',
    planName: 'Standard',
    status: 'active',
    writeAccess: true,
    trialEndsAt: null,
    currentPeriodEnd: null,
    graceEndsAt: null,
    cancelAtPeriodEnd: false,
    limits: { stores: null, members: null },
    usage: { stores: 1, members: 1 },
  },
  storePermissions: { 'store-1': PERMISSIONS },
  stores: [
    {
      id: 'store-1',
      name: 'Smoke Store',
      code: 'SMOKE',
      isActive: true,
      timeZone: 'Asia/Tashkent',
      dayStartsAt: '00:00',
    },
  ],
  permissions: PERMISSIONS,
  roleSlugs: ['super_admin'],
  myMaxRank: 100,
  storeRanks: {},
  adminStoreIds: ['store-1'],
  inactiveAdminStoreIds: [],
  needsOnboarding: false,
};

/**
 * Who a smoke signs in as. Before 2026-12 only the super admin was walked,
 * so what staff, a store manager and a purchaser see was never opened
 * before a deploy went live (review: tests, item 1).
 */
export const SMOKE_PERSONAS = ['super', 'manager', 'staff', 'purchaser'] as const;
export type SmokePersona = (typeof SMOKE_PERSONAS)[number];

/**
 * The session of one persona: the super admin above, or a manager, a staff
 * member or a purchaser of the one store, with what their built-in role
 * grants (packages/db/src/seed-data.ts). Everyone belongs to a store: a
 * member of none gets the "no store yet" page and nothing else.
 */
export function smokeSession(persona: SmokePersona): Session {
  if (persona === 'super') return fakeSession;
  const role = BUILTIN_ROLES.find((r) => r.slug === persona);
  if (!role) throw new Error(`no built-in role "${persona}"`);
  const permissions = [...role.permissions];
  return {
    ...fakeSession,
    permissions,
    roleSlugs: [persona],
    myMaxRank: role.rank,
    storePermissions: { 'store-1': permissions },
    storeRanks: { 'store-1': role.rank },
    adminStoreIds: persona === 'manager' ? ['store-1'] : [],
  };
}

/**
 * The store of the personas who are shown the second interface (roadmap
 * P2-03). Its addresses carry the store's id and take nothing but a UUID,
 * as every real store has.
 */
export const NEXT_STORE_ID = '5b1e0c7a-3d42-4f8e-9a61-2c7d8e9f0a1b';

/** The same persona, switched to the second interface, in a store with a real id. */
export function nextSmokeSession(persona: SmokePersona): Session {
  const base = smokeSession(persona);
  const moved = <T>(byStore: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(byStore).map(([, value]) => [NEXT_STORE_ID, value]));
  return {
    ...base,
    ui: { own: 'next', stores: {} },
    stores: base.stores.map((store) => ({ ...store, id: NEXT_STORE_ID })),
    storePermissions: moved(base.storePermissions),
    storeRanks: moved(base.storeRanks),
    adminStoreIds: base.adminStoreIds.map(() => NEXT_STORE_ID),
  };
}

export const fakeTokens = {
  accessToken: 'smoke-access-token',
  refreshToken: 'smoke-refresh-token',
  accessExpiresAt: new Date(Date.now() + 60_000).toISOString(),
  refreshExpiresAt: new Date(Date.now() + 600_000).toISOString(),
};

/**
 * The Telegram WebApp SDK, which the page loads from telegram.org in
 * <head>. `MainButton.setText` throws on empty text like the real one (the
 * WebAppBottomButtonParamInvalid regression). `__compassMainButtonClick()`
 * and `__compassBackButtonClick()` tap the buttons through the handlers the
 * app registered, as Telegram would. The app asks its questions in its own
 * ConfirmSheet (UX-07); `showConfirm` stays because the real SDK has it.
 */
function telegramSdkScript(): string {
  const initData = 'user=' + encodeURIComponent(JSON.stringify(fakeUser)) + '&hash=stub';
  return `
    (function() {
      var noop = function() {};
      var clickHandlers = [];
      var mainBtn = {
        text: '', isVisible: false, isActive: true,
        show: function(){ this.isVisible = true; },
        hide: function(){ this.isVisible = false; },
        enable: function(){ this.isActive = true; },
        disable: function(){ this.isActive = false; },
        setText: function(t){
          if (!t || !String(t).trim()) throw new Error('WebAppBottomButtonParamInvalid (test stub)');
          this.text = t;
        },
        onClick: function(cb){ clickHandlers.push(cb); },
        offClick: function(cb){ clickHandlers = clickHandlers.filter(function(h){ return h !== cb; }); },
        setParams: noop,
      };
      window.__compassMainButtonClick = function() {
        if (!mainBtn.isVisible || !mainBtn.isActive) return false;
        clickHandlers.forEach(function(h){ try { h(); } catch (e) {} });
        return true;
      };
      var backHandlers = [];
      var backBtn = {
        isVisible: false,
        show: function(){ this.isVisible = true; },
        hide: function(){ this.isVisible = false; },
        onClick: function(cb){ backHandlers.push(cb); },
        offClick: function(cb){ backHandlers = backHandlers.filter(function(h){ return h !== cb; }); },
      };
      window.__compassBackButtonClick = function() {
        if (!backBtn.isVisible) return false;
        backHandlers.forEach(function(h){ try { h(); } catch (e) {} });
        return true;
      };
      window.Telegram = {
        WebApp: {
          initData: ${JSON.stringify(initData)},
          initDataUnsafe: { user: ${JSON.stringify(fakeUser)} },
          themeParams: {}, colorScheme: 'light',
          viewportHeight: window.innerHeight, isExpanded: true,
          expand: noop, ready: noop, close: noop,
          onEvent: noop, offEvent: noop,
          MainButton: mainBtn,
          BackButton: backBtn,
          HapticFeedback: { impactOccurred: noop, notificationOccurred: noop },
          showAlert: noop,
          showConfirm: function(_message, callback) {
            if (typeof callback === 'function') callback(true);
          },
          openTelegramLink: noop, openLink: noop,
          setHeaderColor: noop, setBackgroundColor: noop,
        },
      };
    })();
  `;
}

/** Serves the SDK stub in place of telegram.org's script, and also runs it
 *  before any page script in case that request never happens. */
export async function stubTelegramSdk(context: BrowserContext): Promise<void> {
  const script = telegramSdkScript();
  await context.route('**/telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/javascript' },
      body: script,
    }),
  );
  await context.addInitScript({ content: script });
}

// ---------------------------------------------------------------------------
// tRPC stubs
// ---------------------------------------------------------------------------

/** Every procedure, as `router.procedure` (e.g. `catalog.skus`). */
export type TrpcPath = {
  [R in keyof RouterOutputs & string]: `${R}.${keyof RouterOutputs[R] & string}`;
}[keyof RouterOutputs & string];

/** What the procedure at `P` returns. */
export type TrpcOutput<P extends TrpcPath> = P extends `${infer R}.${infer Q}`
  ? R extends keyof RouterOutputs
    ? Q extends keyof RouterOutputs[R]
      ? RouterOutputs[R][Q]
      : never
    : never
  : never;

type Answer<P extends TrpcPath> =
  | TrpcOutput<P>
  | ((request: Request) => TrpcOutput<P> | Promise<TrpcOutput<P>>);

const JSON_HEADERS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
};

/** The procedure path of a tRPC URL (`/trpc/catalog.skus?input=…` →
 *  `catalog.skus`), or null when it is not one. */
function trpcPathOf(url: URL): string | null {
  const at = url.pathname.indexOf('/trpc/');
  return at < 0 ? null : decodeURIComponent(url.pathname.slice(at + '/trpc/'.length));
}

/**
 * Answers every call to one procedure with `answer` (or what it returns for
 * the request). The name must match exactly: a glob such as `order.submit*`
 * would also take `order.submittedVersion`. A later stub for the same
 * procedure replaces an earlier one. An answer function that throws is
 * answered with a 500, which the page logs and the smoke then fails on.
 */
export async function stubTrpc<P extends TrpcPath>(
  context: BrowserContext,
  path: P,
  answer: Answer<P>,
): Promise<void> {
  await context.route(
    (url) => trpcPathOf(url) === path,
    async (route) => {
      try {
        const data = typeof answer === 'function' ? await answer(route.request()) : answer;
        await route.fulfill({
          status: 200,
          headers: JSON_HEADERS,
          body: JSON.stringify({ result: { data } }),
        });
      } catch (err) {
        const message = `smoke stub for ${path} threw: ${(err as Error).message}`;
        console.error(`  ${message}`);
        await route.fulfill({
          status: 500,
          headers: JSON_HEADERS,
          body: JSON.stringify({
            error: { message, code: -32603, data: { code: 'INTERNAL_SERVER_ERROR', path } },
          }),
        });
      }
    },
  );
}

/**
 * Answers every tRPC call no stub took with null and returns the set of
 * their names, for the smoke to fail on. Register it before any stub:
 * Playwright tries the most recently registered matching route first.
 *
 * 2026-11-05: order.submittedVersion (#190) went to the real server with
 * the fake token, got 401, and the failed refresh sent the app back to its
 * login loop; the smoke timed out much later on an unrelated step.
 * `passThrough` names the calls allowed to reach the server.
 */
export async function catchUnstubbedTrpc(
  context: BrowserContext,
  passThrough: ReadonlySet<string> = new Set(),
): Promise<Set<string>> {
  const unstubbed = new Set<string>();
  await context.route('**/trpc/**', async (route) => {
    const path = trpcPathOf(new URL(route.request().url())) ?? '';
    const names = path.split(',');
    if (names.every((n) => passThrough.has(n))) {
      await route.continue();
      return;
    }
    for (const n of names) if (!passThrough.has(n)) unstubbed.add(n);
    // A batched call (an older bundle) wants one result per procedure.
    const one = { result: { data: null } };
    await route.fulfill({
      status: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify(names.length > 1 ? names.map(() => one) : one),
    });
  });
  return unstubbed;
}

/** useRealtime opens /ws?token=…, which the server refuses for the fake
 *  token; refusing it here keeps the retries out of the console. */
export async function blockRealtime(context: BrowserContext): Promise<void> {
  await context.route('**/ws*', (route) => route.abort('connectionrefused'));
}

/** Sign-in by Telegram, answered with the session given, and the nav badges. */
export async function stubSignIn(
  context: BrowserContext,
  session: Session = fakeSession,
): Promise<void> {
  await stubTrpc(context, 'auth.loginModes', {
    environment: { nodeEnv: 'test', releaseChannel: 'development', localRequest: true },
    telegram: { available: true, hasBotToken: true, requiresInitData: true },
    devPersona: { available: false, enabled: false, reason: 'auth.errors.devBypassDisabled' },
    nonTelegram: {
      available: false,
      enabled: false,
      reason: 'auth.errors.nonTelegramLoginDisabled',
    },
  });
  await stubTrpc(context, 'auth.telegramLogin', { tokens: fakeTokens, session });
  // Review MWD-14: the app keeps its tokens in memory, so a reload (or a
  // second visit in one context) renews the session from the refresh
  // cookie before its first call.
  await stubTrpc(context, 'auth.refresh', { tokens: fakeTokens, session });
  await stubTrpc(context, 'auth.me', session);
  // nav.counts (#177): the bottom-nav badges. S2 (2026-11-13): no order
  // waiting for review, so the walks start on Order, not on Review.
  await stubTrpc(context, 'nav.counts', {
    approve: null,
    run: null,
    confirm: null,
    settlementDue: null,
    faceEnrollPending: null,
  });
  // home.today (P2-05): what waits for the person, in the second interface.
  await stubTrpc(context, 'home.today', {
    at: new Date().toISOString(),
    todos: smokeTodos(session),
  });
}

/**
 * Two things that wait, for the second interface's Today and the numbers
 * on its bar: the daily close of the person's first store, and a purchase
 * to start.
 */
export function smokeTodos(session: Session): RouterOutputs['home']['today']['todos'] {
  const store = session.stores[0];
  return [
    { kind: 'buy' as const, orders: 2, stores: 1, estimate: null },
    ...(store
      ? [
          {
            kind: 'dayclose' as const,
            storeId: store.id,
            storeName: store.name,
            date: '2026-12-07',
          },
        ]
      : []),
  ];
}

const NO_PAGES = {
  page: 1,
  pageSize: 20,
  totalCount: 0,
  totalPages: 0,
  hasPrevious: false,
  hasNext: false,
  firstRun: 0,
  lastRun: 0,
};

/**
 * The reads the tabs fire on first render, answered with an empty org that
 * has one store. A smoke that needs data stubs those procedures again after
 * this (the later stub wins).
 */
export async function stubAppReads(context: BrowserContext): Promise<void> {
  await stubTrpc(context, 'catalog.categories', []);
  await stubTrpc(context, 'catalog.skus', []);
  await stubTrpc(context, 'catalog.skuPriceStats', []);
  await stubTrpc(context, 'catalog.stores', []);
  await stubTrpc(context, 'catalog.suppliers', []);
  await stubTrpc(context, 'order.todaySession', null);
  await stubTrpc(context, 'order.todayBatches', []);
  // UX-02: no sent order to repeat.
  await stubTrpc(context, 'order.lastSubmitted', {
    sessionId: null,
    orderDate: null,
    submittedAt: null,
    lines: [],
  });
  // #190: what the store sent for review; null = nothing to show.
  await stubTrpc(context, 'order.submittedVersion', null);
  await stubTrpc(context, 'order.pendingList', []);
  await stubTrpc(context, 'run.list', []);
  await stubTrpc(context, 'run.history', {
    rows: [],
    pageInfo: NO_PAGES,
    summary: { total: '0', itemsTotal: '0', expensesTotal: '0', cash: '0', transfer: '0' },
  });
  await stubTrpc(context, 'run.expenseTemplates', []);
  // Owner 2026-11-23: the receiving record under Receiving; nothing received.
  await stubTrpc(context, 'run.storeReceipts', []);
  await stubTrpc(context, 'run.previewCreatable', {
    date: '2026-05-01',
    today: '2026-05-01',
    sessions: [],
    plannedItems: [],
    perStoreDemand: [],
    perSessionDemand: [],
    supplierBySku: {},
    lastPurchasePriceBySku: {},
    perStoreBudgets: [],
    usualPaymentByStoreSku: {},
    estimate: { cash: '0.00', transfer: '0.00', total: '0.00', unpricedProducts: 0 },
    sessionNotesByStore: {},
    sessionExtrasByStore: {},
    total: 0,
  });
  await stubTrpc(context, 'settlement.get', null);
  await stubTrpc(context, 'settlement.businessDate', {
    storeId: 'store-1',
    date: '2026-05-01',
    timezone: 'Asia/Tashkent',
    canRecordOperatingExpenses: true,
  });
  // The wage picker loads this roster only after a wage row is added.
  // S4: choosing someone fills the line's amount with their daily wage.
  await stubTrpc(context, 'settlement.wageRoster', [
    {
      memberId: 'mem-wage-cashier',
      displayName: 'Wage Cashier',
      roles: [{ id: 'role-cashier', slug: 'cashier', name: 'Cashier' }],
      dailyWage: '120000.00',
    },
    {
      memberId: 'mem-wage-manager',
      displayName: 'Wage Manager',
      roles: [{ id: 'role-manager', slug: 'manager', name: 'Manager' }],
      dailyWage: null,
    },
  ]);
  // S5: the close's expense template shortcuts.
  await stubTrpc(context, 'settlement.expenseTemplates', [
    {
      id: 'tpl-porter',
      label: 'Smoke Porter',
      unitHint: 'trip',
      defaultQty: '2.000',
      defaultUnitPrice: '15000.00',
    },
  ]);
  await stubTrpc(context, 'settlement.recent', []);
  // The Sales page (store staff see it; a role with the daily close does
  // not): no dishes, nothing sold today.
  await stubTrpc(context, 'dishes.list', { dishes: [], ingredients: [] });
  await stubTrpc(context, 'sales.list', []);
  await stubTrpc(context, 'sales.summary', { servings: '0', revenue: null });
  await stubTrpc(context, 'system.health', {
    status: 'ok',
    db: true,
    projectorLag: 0,
    outboxPending: 0,
    outboxOldestSec: null,
    outboxGaveUp24h: 0,
    version: 'smoke',
  });
  await stubTrpc(context, 'system.recentLogs', []);
  await stubTrpc(context, 'system.appConfig', {
    botUsername: 'CompassSmokeBot',
    bulkPurgeAllowed: false,
  });
  // usePhotoUploader (run and confirm pages): disabled keeps photo capture
  // on its data-URI fallback, so no bucket is needed.
  await stubTrpc(context, 'upload.config', {
    enabled: false,
    maxBytes: 8388608,
    allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });
  await stubTrpc(context, 'admin.overview', {
    memberCount: 0,
    storeCount: 0,
    skuCount: 0,
    runCount: 0,
    pendingApprovals: 0,
    ordersThisWeek: 0,
  });
  await stubTrpc(context, 'admin.memberList', []);
  await stubTrpc(context, 'admin.memberStoreAssignments', []);
  await stubTrpc(context, 'admin.storeList', []);
  await stubTrpc(context, 'admin.roleList', []);
  // UX-24: the invite by Telegram ID's check, should a flow reach it.
  await stubTrpc(context, 'admin.memberInvitePreview', { existing: false, displayName: null });
  await stubTrpc(context, 'admin.categoryList', []);
  await stubTrpc(context, 'admin.skuList', []);
  await stubTrpc(context, 'admin.supplierList', []);
  await stubTrpc(context, 'admin.recentEvents', []);
  await stubTrpc(context, 'admin.sessionList', []);
  await stubTrpc(context, 'admin.runList', []);
  await stubTrpc(context, 'admin.submissionHistory', []);
  // Maintenance purges: dry-run answers, in case a flow opens them.
  await stubTrpc(context, 'admin.purgeByDate', {
    dryRun: true,
    total: 0,
    byTable: {},
    date: '2026-05-01',
    scope: { sameDay: { orders: 0, runs: 0 }, linkedOrders: [], linkedRuns: [] },
  });
  await stubTrpc(context, 'admin.purgeAllTestData', {
    dryRun: true,
    total: 0,
    byTable: {},
    orgSlug: 'default',
  });
  await stubTrpc(context, 'admin.purgeSession', {
    dryRun: true,
    total: 0,
    byTable: {},
    sessionId: '00000000-0000-0000-0000-000000000000',
  });
  await stubTrpc(context, 'admin.purgeRun', {
    dryRun: true,
    total: 0,
    byTable: {},
    runId: '00000000-0000-0000-0000-000000000000',
    sessionIds: [],
  });
}
