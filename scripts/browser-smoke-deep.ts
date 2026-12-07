/**
 * Deeper browser smoke. The shallow smoke (`browser-smoke.ts`) just
 * confirms each page renders without JS errors. This one walks the full
 * happy path of the procurement workflow with stubbed network responses,
 * so any UX-level regression (button hidden, click wired wrong, sheet
 * doesn't close, qty doesn't decrement) shows up here before the user
 * sees it.
 *
 * Strategy: the same Telegram WebApp, sign-in and first-render stubs as
 * the shallow smoke (scripts/lib/smokeHarness.ts). The data this walk
 * needs is stubbed again with realistic fixtures, and mutations return
 * fake success responses, so we exercise UI flow without needing a real
 * server-state machine. A tRPC call nothing stubs fails the smoke.
 *
 * Everything is found by `data-testid` (or by role and structure), never
 * by the words on the screen, and the bar may hold any items: a change of
 * copy or of navigation is not a failed deploy (roadmap P2-01, 2026-12).
 * The only text read is the fixtures' own (a product, a store, a person).
 *
 * What it asserts:
 *   - Order tab: the stubbed SKUs with their +/− controls; a + tap brings
 *     up the main action, which submits the order in one tap; the optional
 *     review sheet lists the item.
 *   - Review tab: the submitted session card and the three views of the
 *     filter.
 *   - Run tab: the empty state (no approved sessions are stubbed).
 *   - History tab: search and server-filter controls.
 *   - Close tab: the itemized daily close and its wage picker (filter by
 *     responsibility, selection written back, cancel removes the blank).
 *   - Receive tab: the empty state when nothing is being delivered.
 *   - Admin tab: sections, store detail and its tabs, Operations home,
 *     Live activity, the Telegram BackButton, Maintenance when the build
 *     has it.
 *
 * Usage:
 *   COMPASS_BASE=http://localhost:3000 node --experimental-strip-types scripts/browser-smoke-deep.ts
 *
 * On Windows, run this with Node. Bun's Playwright launcher can hang before
 * Chromium produces any output; the app is not failing in that case.
 */
import type { ConsoleMessage, Page } from 'playwright';
import {
  PRIMARY_NAV_SELECTOR,
  blockRealtime,
  clickNavTab,
  catchUnstubbedTrpc,
  createReport,
  fakeSession,
  launchSmoke,
  smokeBase,
  stubAppReads,
  stubSignIn,
  stubTelegramSdk,
  stubTrpc,
  tid,
  type TrpcOutput,
} from './lib/smokeHarness.ts';

const BASE = smokeBase();
const QTY_INCREMENT_SELECTOR = 'button[data-testid="qty-increment"]';

const FIXTURE_TIME = '2026-05-01T06:00:00.000Z';

const fakeSkus = [
  {
    id: 'sku-apple',
    categoryId: 'cat-fruit',
    code: 'APPLE',
    names: { en: 'Apple' },
    unit: 'kg',
    step: '0.5',
    imageUrl: null,
    suggestedQty: null,
    sortIndex: 0,
    isArchived: false,
  },
  {
    id: 'sku-beef',
    categoryId: 'cat-meat',
    code: 'BEEF',
    names: { en: 'Beef' },
    unit: 'kg',
    step: '0.5',
    imageUrl: null,
    suggestedQty: null,
    sortIndex: 10,
    isArchived: false,
  },
  {
    id: 'sku-knife',
    categoryId: 'cat-tools',
    code: 'KNIFE',
    names: { en: 'Chef Knife' },
    unit: 'pcs',
    step: '1',
    imageUrl: null,
    suggestedQty: null,
    sortIndex: 20,
    isArchived: false,
  },
];
const fakeCategories = [
  {
    id: 'cat-fruit',
    orgId: 'org-default',
    slug: 'fruit',
    names: { en: 'Fruit' },
    sortIndex: 0,
    icon: null,
    isArchived: false,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
  },
  {
    id: 'cat-meat',
    orgId: 'org-default',
    slug: 'meat',
    names: { en: 'Meat' },
    sortIndex: 10,
    icon: null,
    isArchived: false,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
  },
  {
    id: 'cat-tools',
    orgId: 'org-default',
    slug: 'tools',
    names: { en: 'Tools' },
    sortIndex: 20,
    icon: null,
    isArchived: false,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
  },
];

// In-flight session state we mutate as the smoke clicks around, in the
// shape order.todaySession returns.
type OrderSession = Exclude<TrpcOutput<'order.todaySession'>, null>;
let mockSession: OrderSession | null = null;

/** fakeSession's one store, as catalog.stores lists it. */
const fakeStores: TrpcOutput<'catalog.stores'> = fakeSession.stores.map((st) => ({
  id: st.id,
  name: st.name,
  code: st.code,
  isActive: st.isActive,
  orgId: fakeSession.member.orgId,
  timezone: null,
  businessDayStartsAt: '00:00:00',
  uiVariant: null,
  sortIndex: 0,
  address: null,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
  deletedAt: null,
  geoLat: null,
  geoLng: null,
  defaultRoleId: null,
}));

const { record, finish } = createReport();

/**
 * Waits until every selector matches something, for up to 8 s, and says
 * whether they all did. A fixed pause after a tap read a page that loads
 * as its own chunk before it had drawn: right after a deploy the edge
 * cache is cold, and 6d26882f's first smoke failed so.
 */
async function waitForAll(page: Page, selectors: string[]): Promise<string[]> {
  const missing: string[] = [];
  for (const selector of selectors) {
    await page
      .waitForSelector(selector, { state: 'attached', timeout: 8_000 })
      .catch(() => missing.push(selector));
  }
  return missing;
}

/** The dialog on screen (a sheet), and the buttons of its footer. */
const DIALOG = '[role="dialog"]';
const DIALOG_FOOTER_BUTTON = `${DIALOG} [data-sheet-footer] button`;

async function run() {
  const { browser, context } = await launchSmoke({
    viewport: { width: 414, height: 896 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7) Mobile/15E148',
  });
  // First, so every stub registered after it takes precedence. system.log
  // (the page's own error reports) may reach the server.
  const unstubbed = await catchUnstubbedTrpc(context, new Set(['system.log']));
  await stubTelegramSdk(context);
  await stubSignIn(context);
  await stubAppReads(context);
  await blockRealtime(context);

  // The data this walk needs, over the empty first-render answers.
  await stubTrpc(context, 'catalog.categories', fakeCategories);
  await stubTrpc(context, 'catalog.skus', fakeSkus);
  await stubTrpc(context, 'catalog.stores', fakeStores);

  // Order: dynamic state machine.
  await stubTrpc(context, 'order.todaySession', () => mockSession);
  await stubTrpc(context, 'order.adjustItem', (request) => {
    const body = request.postDataJSON() as { storeId: string; skuId: string; qty: string };
    const me = fakeSession.member.memberId;
    mockSession ??= {
      id: 'sess-smoke',
      storeId: body.storeId,
      initiatedByMemberId: me,
      submittedByMemberId: null,
      orderDate: '2026-05-01',
      status: 'draft',
      claimedByMemberId: null,
      claimedByDisplayName: null,
      claimedAt: null,
      submittedAt: null,
      decidedAt: null,
      decidedByMemberId: null,
      decidedByDisplayName: null,
      rejectReason: null,
      runId: null,
      lastSeq: 0,
      notes: null,
      extras: [],
      totals: [],
      items: [],
    };
    const now = new Date().toISOString();
    const existing = mockSession.items.find((i) => i.skuId === body.skuId);
    if (existing) Object.assign(existing, { qty: body.qty, updatedAt: now });
    else
      mockSession.items.push({
        skuId: body.skuId,
        contributorMemberId: me,
        qty: body.qty,
        note: null,
        updatedByMemberId: me,
        updatedAt: now,
      });
    mockSession.totals = mockSession.items
      .filter((i) => Number(i.qty) > 0)
      .map((i) => ({ skuId: i.skuId, qty: i.qty }));
    mockSession.lastSeq += 1;
    return { sessionId: mockSession.id, lastSeq: mockSession.lastSeq, applied: ['ItemAdjusted'] };
  });
  await stubTrpc(context, 'order.submit', () => {
    if (mockSession) {
      mockSession.status = 'submitted';
      mockSession.submittedAt = new Date().toISOString();
      mockSession.submittedByMemberId = fakeSession.member.memberId;
      mockSession.lastSeq += 1;
    }
    return { lastSeq: mockSession?.lastSeq ?? 0 };
  });
  await stubTrpc(context, 'order.pendingList', () => {
    if (mockSession?.status !== 'submitted') return [];
    const s = mockSession;
    return [
      {
        id: s.id,
        orgId: fakeSession.member.orgId,
        storeId: s.storeId,
        orderDate: s.orderDate,
        status: s.status,
        runId: s.runId,
        claimedByMemberId: s.claimedByMemberId,
        claimedAt: s.claimedAt,
        submittedAt: s.submittedAt,
        decidedAt: s.decidedAt,
        decidedByMemberId: s.decidedByMemberId,
        rejectReason: s.rejectReason,
        lastSeq: s.lastSeq,
        updatedAt: new Date().toISOString(),
        notes: s.notes,
        initiatedByMemberId: s.initiatedByMemberId,
        submittedByMemberId: s.submittedByMemberId,
        previousClaimerMemberId: null,
        storeName: 'Smoke Store',
        storeCode: 'SMOKE',
        itemCount: s.totals.length,
        totalQty: s.totals.reduce((sum, t) => sum + Number(t.qty), 0).toFixed(1),
        // No prices in this walk: no estimate.
        estimatedTotal: null,
        estimatedCash: null,
        estimatedTransfer: null,
        estimatedKnown: 0,
        estimatedUnknown: 0,
        claimedByDisplayName: s.claimedByDisplayName,
        claimedByAvatarUrl: null,
        previousClaimerDisplayName: null,
        attribDisplayName: fakeSession.user.displayName,
        attribAvatarUrl: null,
        contributorCount: 1,
      },
    ];
  });
  await stubTrpc(context, 'order.sessionDetail', () => {
    if (!mockSession) throw new Error('order.sessionDetail asked before any order was started');
    return {
      ...mockSession,
      claimedByAvatarUrl: null,
      previousClaimerDisplayName: null,
      totals: mockSession.totals.map((t) => ({ ...t, usualPayment: null })),
      // ORD-09: the detail names each line's contributor.
      items: mockSession.items.map((i) => ({
        ...i,
        contributorName: fakeSession.user.displayName,
      })),
    };
  });

  await stubTrpc(context, 'admin.overview', {
    memberCount: 1,
    storeCount: 1,
    skuCount: 5,
    runCount: 0,
    pendingApprovals: 1,
    ordersThisWeek: 1,
  });
  // M1.4 (2026-05-06): the store-first nav needs at least one store
  // and one member from these endpoints to drive its drill-down. The
  // synthetic data mirrors the auth.me fake session's `stores` array
  // so member-counts line up. Old smoke routes returned [] here,
  // which silently produced the empty state and hid the drill-into-
  // store flow from regression coverage.
  await stubTrpc(context, 'admin.memberList', [
    {
      memberId: 'mem-smoke',
      userId: 'u-smoke',
      tgUserId: '123456789',
      tgUsername: 'smoke',
      displayName: 'Smoke',
      avatarUrl: null,
      status: 'active',
      uiVariant: null,
      joinedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      roles: [],
      stores: [{ id: 'store-1', name: 'Smoke Store', code: 'SMOKE' }],
      inactiveStores: [],
      statusOutOfReach: false,
      nameShared: false,
    },
  ]);
  await stubTrpc(context, 'admin.storeList', [
    {
      id: 'store-1',
      name: 'Smoke Store',
      code: 'SMOKE',
      address: null,
      uiVariant: null,
      timezone: null,
      isActive: true,
      createdAt: new Date().toISOString(),
      defaultRoleId: null,
      defaultRoleSlug: null,
      defaultRoleName: null,
      archived: false,
    },
  ]);

  const page = await context.newPage();
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(`${err.name}: ${err.message}`));

  console.log(`▶ Deep browser smoke against ${BASE}\n`);

  try {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), {
      timeout: 15_000,
    });
    await page.waitForSelector(PRIMARY_NAV_SELECTOR, { timeout: 8_000 });
    record('Auth + Shell ready', true);

    // ---- Bottom nav ----
    // Which items the bar holds and in what order is the app's business
    // (tabGroups.ts, navLayout.ts and their unit tests). Here: it has
    // items, each shows a word, and every page this walk needs can be
    // reached (clickNavTab finds it in the bar, on a switch or under More).
    const barKeys = await page
      .locator(`${PRIMARY_NAV_SELECTOR} button`)
      .evaluateAll((els) => els.map((e) => (e.getAttribute('data-testid') ?? '').slice(4)));
    record('BottomNav has its items', barKeys.length >= 2, barKeys.join(' / '));
    const barWords = await page
      .locator(`${PRIMARY_NAV_SELECTOR} button .app-nav-label`)
      .evaluateAll((els) =>
        els
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .map((e) => (e.textContent ?? '').trim()),
      );
    record(
      'every BottomNav item shows its word',
      barWords.length === barKeys.length && barWords.every((w) => w.length > 0),
      `${barWords.length} of ${barKeys.length}`,
    );
    await clickNavTab(page, 'order');
    // 2026-12: Settings opens from the button on the page's first line.
    await page.locator('[data-testid="open-settings"]').click();
    const settingsOpened = await page
      .waitForSelector('[role="dialog"]', { timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    record('the Settings button opens the settings sheet', settingsOpened);
    await page.keyboard.press('Escape');
    await page
      .waitForSelector('[role="dialog"]', { state: 'detached', timeout: 5_000 })
      .catch(() => undefined);
    const switchKeys = await page
      .locator(`${tid('group-switch')} [data-testid^="group-"]`)
      .evaluateAll((els) => els.map((e) => (e.getAttribute('data-testid') ?? '').slice(6)));
    record(
      'the page of a shared bar item has its switch',
      switchKeys.length === 0 || switchKeys.includes('order'),
      switchKeys.join(' / ') || 'no shared item',
    );

    // ---- Order page interaction ----
    // BottomNav order tab is the default per Shell's first tab (nav.counts
    // is stubbed with nothing to review, so the start stays off Review).
    // M1.12: PageHeader was removed — wait for an OrderPage-specific
    // affordance instead. The increment control exists on every SKU card,
    // so their presence both confirms render and is robust to whatever
    // copy lands in the sticky context strip.
    await page.waitForSelector(QTY_INCREMENT_SELECTOR, { timeout: 8_000 });
    record('OrderPage rendered', true);

    // Find the Apple row's "+" button through QtyControl's stable test
    // contract (with older-English-bundle fallbacks above).
    const incButtons = await page.$$(QTY_INCREMENT_SELECTOR);
    record(`Order page has +/- controls (${incButtons.length})`, incButtons.length >= 3);
    // Nothing chosen yet: no main action.
    const mainBefore = await page.locator(tid('page-main-button')).count();

    // Tap + on the first SKU (Apple, step 0.5 → goes from 0 to 0.5).
    if (incButtons.length > 0) {
      await incButtons[0]!.click();
      await page.waitForTimeout(500);
      record('Order page accepts a + tap (no JS error)', pageErrors.length === 0);
    }

    // Review OPS-39: choosing an item brings up the main action (the
    // in-page PageMainButton; none while the order is empty).
    const mainButton = page.locator(tid('page-main-button'));
    const mainShown = await mainButton
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    record(
      'Order page shows its main action once an item is chosen',
      mainBefore === 0 && mainShown,
      `before the tap: ${mainBefore}, after: ${mainShown ? 1 : 0}`,
    );
    // 2026-12: the words are on the button, and are its accessible name.
    const shownWords = (
      (await page
        .locator(tid('page-main-button-text'))
        .last()
        .textContent()
        .catch(() => '')) ?? ''
    ).trim();
    const mainName = ((await mainButton.getAttribute('aria-label').catch(() => '')) ?? '').trim();
    record(
      'the main button shows its words',
      shownWords.length > 0 && shownWords === mainName,
      shownWords ? `${shownWords.length} characters` : 'no words on the button',
    );

    // ---- Approve tab ----
    // Submission flow (O1, 2026-11-13):
    //   1. The review button (optional) opens the review sheet; it is closed.
    //   2. The main action fires submit in one tap.
    await page
      .locator(tid('order-view'))
      .click()
      .catch(() => undefined);
    const reviewLine = await page
      .waitForSelector(`${DIALOG} ${tid('review-line-sku-apple')}`, { timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    record('the review sheet opens with the chosen item', reviewLine);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await mainButton.click().catch(() => undefined);
    await page.waitForTimeout(700);
    record('Order submitted after one tap on the main action', mockSession?.status === 'submitted');

    // Sheet should auto-close onSuccess. If not, the click below won't
    // resolve because the dialog overlay intercepts pointer events.
    const stillOpen = await page.$('[role="dialog"]');
    if (stillOpen) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
    await clickNavTab(page, 'approve');
    // The list loads after the page (a skeleton first, 2026-11-15): wait
    // for the card and its Approve button.
    const card = `[data-approval-id="sess-smoke"]`;
    const cardMissing = await waitForAll(page, [card, `${card} ${tid('approval-approve')}`]);
    const cardText = await page
      .locator(card)
      .innerText()
      .catch(() => '');
    record(
      'ApprovalPage shows the submitted session card',
      cardMissing.length === 0 && cardText.includes(fakeSession.user.displayName),
      cardMissing.join(', ') || cardText.split('\n').slice(0, 3).join(' / '),
    );
    // 2026-11-15 (owner): the three views moved into the dock's filter
    // button; its sheet lists them.
    await page.click(tid('dock-filter'));
    const viewsMissing = await waitForAll(
      page,
      ['pending', 'approved', 'rejected'].map((v) => `${DIALOG} ${tid(`dock-filter-option-${v}`)}`),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    record(
      'ApprovalPage filter lists its three views',
      viewsMissing.length === 0,
      viewsMissing.length > 0 ? `missing ${viewsMissing.join(', ')}` : undefined,
    );

    // ---- Run tab ----
    await clickNavTab(page, 'run');
    const runMissing = await waitForAll(page, [tid('run-empty')]);
    record(
      'RunPage renders its empty state when no order is approved',
      runMissing.length === 0,
      runMissing.join(', ') || undefined,
    );

    // ---- History tab: server search/filter/pagination shell ----
    await clickNavTab(page, 'history');
    const historyMissing = await waitForAll(page, [tid('history-search'), tid('history-filters')]);
    record(
      'HistoryPage shows search and server-filter controls',
      historyMissing.length === 0,
      historyMissing.join(', ') || undefined,
    );

    // ---- Daily close tab ----
    await clickNavTab(page, 'settlement');
    const closeMissing = await waitForAll(page, [
      tid('settlement-online-revenue'),
      tid('settlement-cash-on-hand'),
      tid('settlement-expenses'),
      tid('settlement-wages'),
      tid('settlement-add-expense'),
      tid('settlement-add-wage'),
    ]);
    record(
      'SettlementPage shows itemized daily-close outflows',
      closeMissing.length === 0,
      closeMissing.join(', ') || undefined,
    );

    // S5 (2026-11-13): an expense template adds a line with its label as
    // the reason and qty × price as the amount.
    await page
      .locator(tid('expense-template-tpl-porter'))
      .click()
      .catch(() => {
        /* record() below captures a missing shortcut */
      });
    const expenseLine = page.locator(`${tid('settlement-expenses')} ${tid('detail-line')}`).first();
    const templateLine = {
      amount: await expenseLine
        .locator('input')
        .first()
        .inputValue({ timeout: 5_000 })
        .catch(() => ''),
      reason: await expenseLine
        .locator('textarea')
        .first()
        .inputValue({ timeout: 5_000 })
        .catch(() => ''),
    };
    record(
      'An expense template adds a filled-in expense line',
      templateLine.amount === '30000' && templateLine.reason === 'Smoke Porter',
      JSON.stringify(templateLine),
    );

    // Wage rows must use the current store's employee picker instead of a
    // free-text recipient. Exercise its responsibility filter and selection
    // write-back, which is intentionally an on-demand settlement.wageRoster
    // query rather than the admin employee directory.
    // Review CONF-11: the employees are the kit's picker rows (radios).
    const addWage = page.locator(tid('settlement-add-wage'));
    await addWage.click();
    const wagePicker = page.locator(DIALOG);
    const cashier = wagePicker.locator(tid('wage-employee-mem-wage-cashier'));
    const manager = wagePicker.locator(tid('wage-employee-mem-wage-manager'));
    const wageLines = page.locator(`${tid('settlement-wages')} ${tid('detail-line')}`);
    const pickerLoaded = await cashier
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    record('Wage picker loads current-store employees', pickerLoaded);

    let pickerReady = pickerLoaded;
    if (pickerReady) {
      // A cancelled brand-new picker must not strand an invalid blank wage
      // row in the close. Reopen afterward for the responsibility flow.
      await page.keyboard.press('Escape');
      await wagePicker.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {
        /* record() below captures an unclosed picker */
      });
      // Waited for: the picker leaves the page a moment before the line
      // under it is taken away again.
      const emptyAgain = await wageLines
        .first()
        .waitFor({ state: 'detached', timeout: 5_000 })
        .then(() => true)
        .catch(() => false);
      record('Cancelling a new wage picker removes its blank detail', emptyAgain);

      await addWage.click();
      pickerReady = await cashier
        .waitFor({ state: 'visible', timeout: 8_000 })
        .then(() => true)
        .catch(() => false);
    } else {
      record('Cancelling a new wage picker removes its blank detail', false, 'picker did not load');
    }

    if (pickerReady) {
      const roleFilter = wagePicker.locator(tid('wage-role-filter'));
      await roleFilter.selectOption('role-manager');
      const managerVisible = await manager
        .waitFor({ state: 'visible', timeout: 5_000 })
        .then(() => true)
        .catch(() => false);
      const cashierHidden = await cashier
        .waitFor({ state: 'hidden', timeout: 5_000 })
        .then(() => true)
        .catch(() => false);
      record(
        'Wage picker filters employees by responsibility',
        managerVisible && cashierHidden,
        `manager shown: ${managerVisible}, cashier hidden: ${cashierHidden}`,
      );

      await roleFilter.selectOption('role-cashier');
      await cashier.click();
      await wagePicker.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {
        /* the parent-row assertion below captures a failed close */
      });
      const wageLineText = await wageLines
        .first()
        .innerText({ timeout: 5_000 })
        .catch(() => '');
      record(
        'Wage picker writes selected employee into wage detail',
        wageLineText.includes('Wage Cashier') && (await wagePicker.count()) === 0,
        wageLineText.replace(/\s+/g, ' ').slice(0, 120),
      );
      // S4 (2026-11-13): and fills the amount with their daily wage.
      const wageAmount = await wageLines
        .first()
        .locator('input')
        .first()
        .inputValue({ timeout: 5_000 })
        .catch(() => '');
      record('Choosing an employee fills in their daily wage', wageAmount === '120000', wageAmount);
    } else {
      record('Wage picker filters employees by responsibility', false, 'picker did not load');
      record('Wage picker writes selected employee into wage detail', false, 'picker did not load');
    }

    // ---- Confirm tab ----
    // UX-07: leaving with unsaved settlement input asks in the app's own
    // sheet (no longer Telegram's popup); its first button discards and
    // lets the tab change. The tap that leaves the daily close is on
    // another bar item; Receiving is then opened as usual.
    const elsewhere = barKeys.find((key) => key !== 'settlement' && key !== 'more') ?? 'order';
    await page.click(`${PRIMARY_NAV_SELECTOR} ${tid(`nav-${elsewhere}`)}`);
    const leavePrompted = await page
      .locator(DIALOG_FOOTER_BUTTON)
      .first()
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    if (leavePrompted) {
      await page.locator(DIALOG_FOOTER_BUTTON).first().click();
      await page
        .locator(DIALOG)
        .waitFor({ state: 'detached', timeout: 5_000 })
        .catch(() => undefined);
    }
    record('Unsaved settlement prompts before changing tabs', leavePrompted);
    await clickNavTab(page, 'confirm');
    const confirmMissing = await waitForAll(page, [tid('confirm-wait-nothing')]);
    record(
      'ConfirmPage shows nothing-to-confirm empty state',
      confirmMissing.length === 0,
      confirmMissing.join(', ') || undefined,
    );

    // ---- Admin tab ----
    // Admin landing page reorganized 2026-05-06 (M1.4 store-first) —
    // 5 top-level sections: Workspace (D23, was Organization), Stores (now top-level),
    // Roles & Permissions (promoted from People sub-tab), Catalog
    // (Stores moved out), Operations. People management lives inside
    // Stores → <store> → Team.
    await clickNavTab(page, 'admin');
    const sectionsMissing = await waitForAll(
      page,
      ['organization', 'stores', 'permissions', 'catalog', 'operations'].map((key) =>
        tid(`admin-section-${key}`),
      ),
    );
    record(
      'AdminPage shows the 5 store-first top-level sections',
      sectionsMissing.length === 0,
      sectionsMissing.join(', ') || undefined,
    );

    // Drill into Stores → the store of the session.
    await page.click(tid('admin-section-stores'));
    const storeListLoaded = (await waitForAll(page, [tid('admin-store-store-1')])).length === 0;
    record('Stores section lists the store', storeListLoaded);

    if (storeListLoaded) {
      await page.click(tid('admin-store-store-1'));
      // M1.22: the store detail's four parts, Inventory (M2.0a) and Sales
      // (M2.0c) among them. Only their presence: tapping one would change
      // the persisted part, and the BackButton steps below assume Team.
      const tabsMissing = await waitForAll(
        page,
        ['team', 'settings', 'inventory', 'sales'].map((key) => tid(`store-tab-${key}`)),
      );
      record(
        'Store detail shows its Team / Settings / Inventory / Sales parts',
        tabsMissing.length === 0,
        tabsMissing.join(', ') || undefined,
      );

      // Back to Admin home via two BackButton presses (store detail →
      // store list → home).
      const back1 = await page.evaluate(() => {
        const w = window as unknown as { __compassBackButtonClick?: () => boolean };
        return typeof w.__compassBackButtonClick === 'function'
          ? w.__compassBackButtonClick()
          : false;
      });
      await page.waitForTimeout(200);
      const back2 = await page.evaluate(() => {
        const w = window as unknown as { __compassBackButtonClick?: () => boolean };
        return typeof w.__compassBackButtonClick === 'function'
          ? w.__compassBackButtonClick()
          : false;
      });
      await page.waitForTimeout(200);
      record('Telegram BackButton drills out of store detail', back1 && back2);
    } else {
      // Skip the store-detail assertions but record that we tried.
      record(
        'Store detail shows its Team / Settings / Inventory / Sales parts',
        false,
        'skipped — the store list never showed the store',
      );
      record(
        'Telegram BackButton drills out of store detail',
        false,
        'skipped — store detail never reached',
      );
      // One BackButton press to return to admin home so the rest of
      // the flow (Operations drill) starts from a clean state.
      await page.evaluate(() => {
        const w = window as unknown as { __compassBackButtonClick?: () => boolean };
        if (typeof w.__compassBackButtonClick === 'function') w.__compassBackButtonClick();
      });
      await page.waitForTimeout(200);
    }

    // Drill into Operations → its home lists Live activity, Order history
    // and Finance (M1.15).
    await page.click(tid('admin-section-operations'));
    const opsMissing = await waitForAll(
      page,
      ['activity', 'history', 'finance'].map((key) => tid(`admin-sub-${key}`)),
    );
    record(
      'Operations home lists Live activity / Order history / Finance',
      opsMissing.length === 0,
      opsMissing.join(', ') || undefined,
    );

    // Drill into Live activity → its stat tiles.
    await page.click(tid('admin-sub-activity'));
    const tilesMissing = await waitForAll(page, [tid('admin-tile-pending-approvals')]);
    record(
      'Live activity stat tiles render',
      tilesMissing.length === 0,
      tilesMissing.join(', ') || undefined,
    );

    // Back via the (stubbed) Telegram BackButton — should land on
    // Operations sub-home (not all the way to Admin home).
    const backed = await page.evaluate(() => {
      const w = window as unknown as { __compassBackButtonClick?: () => boolean };
      return typeof w.__compassBackButtonClick === 'function'
        ? w.__compassBackButtonClick()
        : false;
    });
    record('Telegram BackButton wired in admin sub-pages', backed);
    await page.waitForTimeout(200);
    // Maintenance shows to a super_admin (the smoke user is one) only in a
    // build made with VITE_ENABLE_MAINTENANCE=1; production builds leave it
    // out, so the check runs where the entry is there.
    const maintenance = page.locator(tid('admin-sub-maintenance'));
    if ((await maintenance.count()) > 0) {
      await maintenance.click();
      const maintMissing = await waitForAll(page, [tid('admin-maintenance')]);
      record(
        'Maintenance section visible',
        maintMissing.length === 0,
        maintMissing.join(', ') || undefined,
      );
    } else {
      record(
        'Maintenance section visible',
        true,
        'not in this build (VITE_ENABLE_MAINTENANCE is off)',
      );
    }

    // Final aggregate.
    record('zero pageerror events', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
    const filtered = consoleErrors.filter(
      (e) =>
        !/(401|UNAUTHORIZED|FORBIDDEN)/.test(e) &&
        !/WebSocket connection to.*\/ws/i.test(e) &&
        !/HTTP Authentication failed/.test(e) &&
        // M1.22: smoke flow legitimately triggers 4xx in some paths
        // (e.g. submitting an already-submitted session re-runs the
        // mutation and gets PRECONDITION_FAILED → browser logs a
        // "status of 4xx" stock message at console.error level).
        // These aren't smoke failures — they're expected business
        // rejections. Filter them; only INTERNAL_SERVER_ERROR and
        // raw JS pageerrors should fail the run.
        !/status of 4\d\d/.test(e),
    );
    record(
      'zero unexpected console.error',
      filtered.length === 0,
      filtered.slice(0, 2).join(' | '),
    );
    record(
      'every tRPC call the page made is stubbed',
      unstubbed.size === 0,
      unstubbed.size ? `unstubbed: ${[...unstubbed].sort().join(', ')}` : undefined,
    );
  } finally {
    await browser.close();
  }

  finish();
}

run().catch((err) => {
  console.error('deep smoke threw:', err);
  process.exit(2);
});
