/**
 * Headless browser smoke against the live URL.
 *
 * Catches the kind of bug that only surfaces inside a real DOM:
 * `WebAppBottomButtonParamInvalid`, the "black screen" module-load
 * failure, the broken ICU plural rendering, etc.
 *
 * Strategy (shared with browser-smoke-deep.ts, see scripts/lib/smokeHarness.ts):
 *   1. Replace the Telegram WebApp SDK with a stub carrying fake initData,
 *      so AuthGate's auto-login path can't throw.
 *   2. Answer auth.telegramLogin and every read the tabs fire with stubs
 *      (so we don't need a valid bot token to test the UI). A tRPC call
 *      nothing stubs fails the smoke by name instead of reaching the
 *      server with the fake token.
 *   3. Open the URL, wait for `<html class="ready">`, and assert each tab
 *      renders without unhandled JS errors.
 *   4. Do that once for each persona (super admin, store manager, store
 *      staff, purchaser): each sees its own bar and its own pages.
 *
 *   5. Then once more for each persona switched to the second interface
 *      (roadmap P2-03): its frame, its bar and its addresses. Its screens
 *      are walked as they are built.
 *
 * Nothing here reads the words on the screen or expects a given set of bar
 * items: elements are found by `data-testid` (roadmap P2-01, 2026-12).
 *
 * Usage:
 *   COMPASS_BASE=https://<your-tunnel>.trycloudflare.com node --experimental-strip-types scripts/browser-smoke.ts
 *   COMPASS_BASE=http://localhost:3000                   node --experimental-strip-types scripts/browser-smoke.ts
 *
 * On Windows, run this with Node. Bun's Playwright launcher can hang before
 * Chromium produces any output; the app is not failing in that case.
 *
 * COMPASS_BASE is required (P0-4, 2026-05-17 — stale-default footgun removed).
 */
import { fileURLToPath } from 'node:url';
import type { BrowserContext, ConsoleMessage } from 'playwright';
import {
  HEADLESS,
  PRIMARY_NAV_SELECTOR,
  SMOKE_PERSONAS,
  clickNavTab,
  blockRealtime,
  catchUnstubbedTrpc,
  createReport,
  launchSmoke,
  nextSmokeSession,
  smokeBase,
  smokeSession,
  smokeTodos,
  stubAppReads,
  stubSignIn,
  stubTelegramSdk,
  tid,
  type SmokePersona,
} from './lib/smokeHarness.ts';

const BASE = smokeBase();
const { record, finish } = createReport();

/**
 * Review OPS-40 (2026-11-11): a failure screenshot goes under the repo's
 * test-results/ (ignored), wherever the script runs from. It used to land
 * in the working directory, unignored, and the next deploy refused the
 * dirty tree.
 */
const failureShot = (name: string): string =>
  fileURLToPath(new URL(`../test-results/${name}`, import.meta.url));

const CONTEXT_OPTIONS = {
  viewport: { width: 414, height: 896 }, // iPhone 11 Pro
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
};

/** Stub-mode noise: the refused WebSocket (blockRealtime) is logged to the console. */
const isNoise = (e: string) =>
  /WebSocket connection to.*\/ws/i.test(e) || /HTTP Authentication failed/.test(e);

/** Opens the app as one persona and opens every page its bar leads to. */
async function walk(context: BrowserContext, persona: SmokePersona): Promise<void> {
  const say = (name: string) => `${persona}: ${name}`;
  // First, so every stub registered after it takes precedence.
  const unstubbed = await catchUnstubbedTrpc(context, new Set(['system.log']));
  await stubTelegramSdk(context);
  await stubSignIn(context, smokeSession(persona));
  await stubAppReads(context);
  await blockRealtime(context);

  const page = await context.newPage();
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const trpcCalls: Array<{ method: string; url: string; status?: number }> = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    if (process.env.SMOKE_VERBOSE) {
      console.log(`  [${persona} console.${msg.type()}] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(`${err.name}: ${err.message}`));
  page.on('request', (req) => {
    if (req.url().includes('/trpc/')) trpcCalls.push({ method: req.method(), url: req.url() });
  });
  page.on('response', (res) => {
    if (res.url().includes('/trpc/')) {
      const last = trpcCalls.find((c) => c.url === res.url() && c.status === undefined);
      if (last) last.status = res.status();
    }
  });
  const errorCount = () => consoleErrors.filter((e) => !isNoise(e)).length + pageErrors.length;
  /** Runs one step and records whether it brought a new JS error. */
  const step = async (name: string, action: () => Promise<void>): Promise<void> => {
    const before = errorCount();
    let threw = '';
    try {
      await action();
      await page.waitForTimeout(400); // let render + suspended queries settle
    } catch (err) {
      threw = (err as Error).message.split('\n')[0] ?? 'failed';
    }
    const added = errorCount() - before;
    record(say(name), added === 0 && !threw, threw || `+${added}`);
  };

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
  record(say('page loaded'), true);

  // Boot splash should disappear once main.tsx mounts React (adds .ready).
  try {
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), {
      timeout: 15_000,
    });
    record(say('React mounted (.ready class added)'), true);
  } catch (err) {
    record(say('React mounted (.ready class added)'), false, (err as Error).message);
    await page.screenshot({ path: failureShot(`smoke-failure-${persona}.png`), fullPage: true });
  }

  // Auth should resolve (fake telegramLogin) → AuthGate releases → Shell
  // mounts. The first line of the page is there for every role; the bar is
  // not (a role with one page has none).
  try {
    await page.waitForSelector(tid('shell-header'), { timeout: 8_000 });
    record(say('signed in, the page has its first line'), true);
  } catch {
    record(say('signed in, the page has its first line'), false, 'the shell did not appear');
    // Capture diagnostics: which tRPC calls fired, what's currently on screen.
    console.log(`\n  --- ${persona}: tRPC calls so far ---`);
    for (const c of trpcCalls)
      console.log(`    ${c.method} ${new URL(c.url).pathname}  status=${c.status ?? '(no resp)'}`);
    const authDebug = await page.evaluate(() =>
      JSON.stringify(
        (window as unknown as { __compassAuthDebug?: unknown }).__compassAuthDebug ?? null,
      ),
    );
    console.log('  --- diagnostic: AuthGate render state ---');
    console.log('    ' + authDebug);
    const rootHtml = await page.evaluate(
      () => document.querySelector('#root')?.innerHTML.slice(0, 800) ?? '(no #root)',
    );
    console.log('  --- diagnostic: #root html (first 800 chars) ---');
    console.log('    ' + rootHtml.replace(/\n/g, '\n    '));
    await page.screenshot({
      path: failureShot(`smoke-failure-shell-${persona}.png`),
      fullPage: true,
    });
    return;
  }

  // Every page the bar leads to, and every page of a bar item that holds
  // two (the switch on the page's first line). More (a page with the tabs
  // the bar has no room for, and Admin) is walked after the bar.
  const keysOf = (selector: string, prefix: string) =>
    page
      .locator(selector)
      .evaluateAll(
        (els, p) => els.map((e) => (e.getAttribute('data-testid') ?? '').slice(p.length)),
        prefix,
      );
  const barKeys = (await keysOf(`${PRIMARY_NAV_SELECTOR} button`, 'nav-')).filter(
    (key) => key !== 'more',
  );
  const opened: string[] = [];
  /**
   * The page a tap asked for is the one on screen: `current` (its bar item
   * or its option of the switch, marked as the current one) is there and
   * the change of page has ended. 2026-12: the walk used to give a tap
   * 400 ms. Against the live address a page changed later than that, the
   * walk read the switch of the page before, tapped its options and went
   * back there; when that page left in between, the tap timed out.
   */
  const shown = async (current: string) => {
    await page.waitForSelector(current, { timeout: 15_000 });
    await page.waitForFunction(() => !document.documentElement.dataset.vt, undefined, {
      timeout: 15_000,
    });
  };
  const barItemShown = (key: string) =>
    shown(`${PRIMARY_NAV_SELECTOR} ${tid(`nav-${key}`)}[aria-current="page"]`);
  /** The other pages of the item on screen, from the switch on its first line. */
  const walkSwitch = async (from: string | null) => {
    const members = await keysOf(`${tid('group-switch')} [data-testid^="group-"]`, 'group-');
    for (const member of members) {
      if (member === from) continue;
      await step(`page "${member}" (from the switch) opens without a JS error`, async () => {
        await page.click(tid(`group-${member}`));
        await shown(
          `${tid('group-switch')} [role="radio"][aria-checked="true"] ${tid(`group-${member}`)}`,
        );
      });
      opened.push(member);
    }
  };
  for (const key of barKeys) {
    await step(`bar item "${key}" opens without a JS error`, async () => {
      await page.click(`${PRIMARY_NAV_SELECTOR} ${tid(`nav-${key}`)}`);
      await barItemShown(key);
    });
    opened.push(key);
    await walkSwitch(key);
  }
  // A role with one bar item has no bar: its pages are on the switch.
  if (barKeys.length === 0) await walkSwitch(null);
  record(say(`pages opened (${opened.join(', ') || 'the one on screen'})`), true);

  // Every item of the bar has its word under its icon, and every page has
  // the Settings button on its first line.
  const barWords = await page
    .locator(`${PRIMARY_NAV_SELECTOR} button .app-nav-label`)
    .evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));
  const barItems = await page.locator(`${PRIMARY_NAV_SELECTOR} button`).count();
  record(
    say('every bar item has its word'),
    barWords.length === barItems && barWords.every((w) => w.length > 0),
    `${barWords.length} of ${barItems}`,
  );
  record(
    say('the page has the Settings button'),
    (await page.locator(tid('open-settings')).count()) === 1,
  );

  const moreSelector = `${PRIMARY_NAV_SELECTOR} ${tid('nav-more')}`;
  if (await page.$(moreSelector)) {
    await step('the More page opens without a JS error', async () => {
      await page.click(moreSelector);
      await barItemShown('more');
    });
    const moreKeys = await keysOf(
      `${tid('more-nav-list')} [data-testid^="nav-"]:not([data-testid^="nav-badge"])`,
      'nav-',
    );
    for (const key of moreKeys) {
      await step(`page "${key}" (from More) opens without a JS error`, () =>
        clickNavTab(page, key),
      );
    }
  }

  record(say('zero pageerror events'), pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  // No tRPC call reaches the server, so a 401 is not expected and not filtered.
  const unexpectedErrors = consoleErrors.filter((e) => !isNoise(e));
  record(
    say('zero unexpected console.error'),
    unexpectedErrors.length === 0,
    unexpectedErrors.slice(0, 3).join(' | '),
  );
  record(
    say('every tRPC call was stubbed'),
    unstubbed.size === 0,
    unstubbed.size ? `unstubbed: ${[...unstubbed].sort().join(', ')}` : undefined,
  );
}

/**
 * Opens the app as one persona who is shown the second interface, and
 * opens every screen its bar leads to. The screens are placeholders until
 * they are built; what is checked is the frame around them: it appears,
 * the bar leads somewhere and says where one is, an address opens its
 * screen again after a reload, and the way back to the present interface
 * is on the screen.
 */
async function walkNext(context: BrowserContext, persona: SmokePersona): Promise<void> {
  const say = (name: string) => `${persona}, second interface: ${name}`;
  const unstubbed = await catchUnstubbedTrpc(context, new Set(['system.log']));
  await stubTelegramSdk(context);
  await stubSignIn(context, nextSmokeSession(persona));
  await stubAppReads(context);
  await blockRealtime(context);

  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error' && !isNoise(msg.text())) errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(`${err.name}: ${err.message}`));
  const pathname = () => new URL(page.url()).pathname;

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30_000 });
  try {
    await page.waitForSelector(tid('next-shell'), { timeout: 20_000 });
    record(say('its frame appears'), true);
  } catch {
    record(say('its frame appears'), false, `no frame; the address is ${pathname()}`);
    await page.screenshot({ path: failureShot(`smoke-failure-next-${persona}.png`) });
    return;
  }
  await page.waitForFunction(() => window.location.pathname.startsWith('/n/'), null, {
    timeout: 5_000,
  });
  record(say('the first screen has an address'), pathname().startsWith('/n/'), pathname());
  record(say('the first line is there'), (await page.locator(tid('next-header')).count()) === 1);

  const items = page.locator(`${tid('next-bar')} button`);
  const count = await items.count();
  const words = await page
    .locator(`${tid('next-bar')} .next-bar-label`)
    .evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));
  record(
    say('every bar item has its word'),
    count >= 2 && words.length === count && words.every((w) => w.length > 0),
    `${words.length} of ${count}`,
  );
  const opened: string[] = [];
  for (let i = 0; i < count; i++) {
    const item = items.nth(i);
    const key = ((await item.getAttribute('data-testid')) ?? '').replace('next-bar-', '');
    const before = errors.length;
    await item.click();
    await page.waitForTimeout(300);
    const lit = (await item.getAttribute('aria-current')) === 'page';
    const drawn = (await page.locator(tid('next-main')).count()) === 1;
    record(
      say(`bar item "${key}" opens its screen`),
      lit && drawn && errors.length === before,
      `lit=${lit} drawn=${drawn} errors=+${errors.length - before} at ${pathname()}`,
    );
    opened.push(pathname());
  }
  record(
    say('each bar item has its own address'),
    new Set(opened).size === opened.length,
    opened.join(' '),
  );

  // What waits (home.today): where the bar has Today, each thing is
  // counted on the bar once, and Today lists them all.
  const waiting = smokeTodos(nextSmokeSession(persona)).length;
  const todayItem = page.locator(tid('next-bar-today'));
  if ((await todayItem.count()) === 1) {
    const numbers = await page
      .locator(`${tid('next-bar')} [data-testid^="next-bar-badge-"]`)
      .evaluateAll((els) => els.map((e) => Number(e.textContent)));
    const onBar = numbers.reduce((sum, n) => sum + n, 0);
    record(say('the bar counts each thing that waits once'), onBar === waiting, `${onBar}`);
    await todayItem.click();
    let listed = '';
    try {
      await page.waitForSelector(tid('next-today'), { timeout: 15_000 });
      listed = (await page.locator(tid('next-today')).getAttribute('data-count')) ?? '';
    } catch {
      /* recorded below */
    }
    record(say('Today lists what waits'), listed === String(waiting), `listed=${listed}`);
  }

  // The picture in the first line opens Me; the address survives a reload
  // (the server answers any address with the app).
  await page.click(tid('next-avatar'));
  await page.waitForTimeout(300);
  const me = pathname();
  await page.reload({ waitUntil: 'domcontentloaded' });
  let back = false;
  try {
    await page.waitForSelector(tid('next-shell'), { timeout: 20_000 });
    back = pathname() === me;
  } catch {
    /* recorded below */
  }
  record(say('a reload opens the same screen'), back, `${me} → ${pathname()}`);
  // The screen is drawn once its part of the app has arrived: wait for it
  // (against the live address that is later than the frame).
  const appears = (testId: string) =>
    page
      .waitForSelector(tid(testId), { timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
  record(
    say('Me has the languages and light or dark'),
    (await appears('next-me-language')) && (await appears('next-me-look')),
  );
  record(
    say('the way back to the present interface is on the screen'),
    await appears('next-back-to-classic'),
  );

  record(say('zero JS errors'), errors.length === 0, errors.slice(0, 3).join(' | '));
  record(
    say('every tRPC call was stubbed'),
    unstubbed.size === 0,
    unstubbed.size ? `unstubbed: ${[...unstubbed].sort().join(', ')}` : undefined,
  );
}

/**
 * A rollback can restore a release from before the second interface had
 * its frame; the deploy says so (scripts/deploy.ts) and that walk is left
 * out, as the release has nothing for it to open.
 */
const WALK_NEXT = process.env.COMPASS_SMOKE_NO_NEXT_SHELL !== '1';

async function run() {
  const { browser, context } = await launchSmoke(CONTEXT_OPTIONS);
  console.log(`▶ Browser smoke against ${BASE} (headless=${HEADLESS})\n`);
  try {
    let own: BrowserContext | null = context;
    for (const persona of SMOKE_PERSONAS) {
      const ctx = own ?? (await browser.newContext(CONTEXT_OPTIONS));
      own = null;
      try {
        await walk(ctx, persona);
      } catch (err) {
        record(`${persona}: walked to the end`, false, (err as Error).message.split('\n')[0]);
      } finally {
        await ctx.close();
      }
    }
    if (!WALK_NEXT) console.log('  (the second interface is not walked: this release has none)');
    for (const persona of WALK_NEXT ? SMOKE_PERSONAS : []) {
      const ctx = await browser.newContext(CONTEXT_OPTIONS);
      try {
        await walkNext(ctx, persona);
      } catch (err) {
        record(
          `${persona}, second interface: walked to the end`,
          false,
          (err as Error).message.split('\n')[0],
        );
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }

  finish();
}

run().catch((err) => {
  console.error('smoke harness threw:', err);
  process.exit(2);
});
