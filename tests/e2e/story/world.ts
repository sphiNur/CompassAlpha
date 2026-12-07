/**
 * The place a night is told in (roadmap P2-06): an organisation of its
 * own, seeded like the development one (two stores, the demo catalogue),
 * with three people who each hold one job: someone of the store's staff,
 * the store's manager, and a purchaser.
 *
 * Each night gets its own organisation, so a night does not start on
 * what another left, and two nights can be compared at the end.
 */
import type { Browser, BrowserContext, Page } from '@playwright/test';
import postgres from 'postgres';
import { API_URL, DATABASE_URL } from '../env';
import { pnpmAtRoot } from '../global-setup';

export type Ui = 'classic' | 'next';
export type Job = 'staff' | 'manager' | 'purchaser';

export interface Person {
  job: Job;
  name: string;
  memberId: string;
}

export interface World {
  slug: string;
  ui: Ui;
  orgId: string;
  store: { id: string; name: string };
  people: Record<Job, Person>;
}

const STORE_CODE = 'KITCHEN';
const NAMES: Record<Job, string> = {
  staff: 'Sanjar Staff',
  manager: 'Malika Manager',
  purchaser: 'Parviz Purchaser',
};
const ROLE: Record<Job, string> = { staff: 'staff', manager: 'manager', purchaser: 'purchaser' };
const JOBS: readonly Job[] = ['staff', 'manager', 'purchaser'];

/** One connection, in the maintenance context: it reads across organisations. */
async function withDb<T>(work: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    await sql`select set_config('app.system_context', 'maintenance', false)`;
    return await work(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Builds the organisation `slug` and its three people. `seq` keeps the
 * Telegram ids of two worlds apart (a person is one account everywhere).
 */
export async function makeWorld(slug: string, ui: Ui, seq: number): Promise<World> {
  pnpmAtRoot(['--filter', '@compass/db', 'seed'], {
    SEED_ORG_SLUG: slug,
    SEED_ORG_NAME: `Night (${ui})`,
  });
  const tgId = (job: Job) => String(910_000_000 + seq * 10 + JOBS.indexOf(job));
  const { orgId, store } = await withDb(async (sql) => {
    const [org] = await sql`select id from auth.organizations where slug = ${slug}`;
    if (!org) throw new Error(`the seed left no organisation "${slug}"`);
    const [row] = await sql`
      select id, name from inventory.stores where org_id = ${org.id} and code = ${STORE_CODE}`;
    if (!row) throw new Error(`the seed left no store ${STORE_CODE} in "${slug}"`);
    return {
      orgId: org.id as string,
      store: { id: row.id as string, name: row.name as string },
    };
  });
  for (const job of JOBS) {
    // Each holds their role at the store, which is also what makes them
    // one of its people (a purchaser buys for the stores they are of).
    pnpmAtRoot([
      'compass',
      'user',
      'grant',
      tgId(job),
      '--role',
      ROLE[job],
      '--org',
      slug,
      '--scope',
      'store',
      '--scope-id',
      store.id,
      '--new-user',
    ]);
  }
  return withDb(async (sql) => {
    const people = {} as Record<Job, Person>;
    for (const job of JOBS) {
      const [member] = await sql`
        select m.id, m.user_id from auth.members m
        join auth.users u on u.id = m.user_id
        where m.org_id = ${orgId} and u.tg_user_id = ${tgId(job)}`;
      if (!member) throw new Error(`no member for the ${job} of "${slug}"`);
      // Named already, so the first start does not ask; and shown the
      // interface this night is told in.
      await sql`
        update auth.users set display_name = ${NAMES[job]}, display_name_locked = true
        where id = ${member.user_id}`;
      await sql`update auth.members set ui_variant = ${ui} where id = ${member.id}`;
      people[job] = { job, name: NAMES[job], memberId: member.id as string };
    }
    return {
      slug,
      ui,
      orgId,
      store: { id: store.id as string, name: store.name as string },
      people,
    };
  });
}

/** An administrator switches a person's interface (what `admin.setUiVariant` writes). */
export async function showInterface(person: Person, ui: Ui): Promise<void> {
  await withDb(
    (sql) => sql`update auth.members set ui_variant = ${ui} where id = ${person.memberId}`,
  );
}

/**
 * What a night left in the database, in a form two nights can be compared
 * in: no ids, no times, no names of people.
 */
export async function whatTheNightLeft(world: World): Promise<Record<string, unknown>> {
  return withDb(async (sql) => {
    const { orgId } = world;
    const orders = await sql`
      select o.status, k.code, i.qty::text as qty
      from read_model.order_sessions_v o
      join read_model.order_items_v i on i.session_id = o.id
      join inventory.skus k on k.id = i.sku_id
      where o.org_id = ${orgId} order by k.code`;
    const runs = await sql`
      select status, actual_total::text as total, actual_cash_total::text as cash,
             actual_transfer_total::text as transfer
      from read_model.market_runs_v where org_id = ${orgId} order by run_index`;
    const bought = await sql`
      select k.code, i.status, i.purchased_qty::text as qty, i.unit_price::text as price,
             i.payment_method as paid
      from read_model.run_items_v i
      join read_model.market_runs_v r on r.id = i.run_id
      join inventory.skus k on k.id = i.sku_id
      where r.org_id = ${orgId} order by k.code`;
    const received = await sql`
      select k.code, d.confirm_status as status, (d.delivered_at is not null) as delivered,
             (d.confirmed_at is not null) as confirmed
      from read_model.run_item_stores_v d
      join read_model.market_runs_v r on r.id = d.run_id
      join inventory.skus k on k.id = d.sku_id
      where r.org_id = ${orgId} order by k.code`;
    const closes = await sql`
      select invoiced_cash_revenue::text as cash, online_revenue::text as online, version
      from inventory.store_daily_settlements where org_id = ${orgId}`;
    const plain = (rows: readonly postgres.Row[]) => rows.map((row) => ({ ...row }));
    return {
      orders: plain(orders),
      runs: plain(runs),
      bought: plain(bought),
      received: plain(received),
      closes: plain(closes),
    };
  });
}

// ---------------------------------------------------------------------
// Signing in

/**
 * The api allows five sign-ins from one address in the minute that
 * begins with the first of them (`AUTH_LIMIT`). A night signs three
 * people in; the sixth of a run waits for that minute to end.
 */
const SIGN_IN_WINDOW_MS = 61_000;
const SIGN_INS_A_WINDOW = 5;
let windowBegan = 0;
let signedIn = 0;
async function waitForSignInSlot(): Promise<void> {
  if (Date.now() - windowBegan >= SIGN_IN_WINDOW_MS) signedIn = 0;
  if (signedIn >= SIGN_INS_A_WINDOW) {
    await new Promise((done) => setTimeout(done, windowBegan + SIGN_IN_WINDOW_MS - Date.now()));
    signedIn = 0;
  }
  if (signedIn === 0) windowBegan = Date.now();
  signedIn += 1;
}

export interface Seat {
  person: Person;
  context: BrowserContext;
  page: Page;
  /** What went wrong on the page: uncaught errors and console errors. */
  problems: string[];
}

/**
 * A phone for one person, signed in the way the development login does
 * (outside the page, so the page starts from the session and the cookie,
 * as it does on a real phone that was signed in before).
 */
export async function seatFor(browser: Browser, person: Person): Promise<Seat> {
  await waitForSignInSlot();
  const context = await browser.newContext();
  const login = await context.request.post(`${API_URL}/trpc/auth.devPersonaLogin`, {
    data: { memberId: person.memberId },
  });
  if (!login.ok())
    throw new Error(`sign-in of ${person.name}: ${login.status()} ${await login.text()}`);
  const { tokens, session } = (await login.json()).result.data;
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (err) => problems.push(`${person.job}: pageerror: ${err.message}`));
  page.on('console', (msg) => {
    // A failed load is noted below, with its address.
    if (msg.type() !== 'error' || msg.text().startsWith('Failed to load resource')) return;
    problems.push(`${person.job}: console.error: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() < 400) return;
    problems.push(`${person.job}: ${res.status()} ${new URL(res.url()).pathname}`);
  });
  // Same origin, no app code: a place to seed storage before the app boots.
  await page.goto('/boot.css');
  await page.evaluate(
    ([accessToken, refreshToken, sessionJson]) => {
      window.localStorage.setItem(
        'compass.auth',
        JSON.stringify({
          state: {
            accessToken,
            refreshToken,
            session: JSON.parse(sessionJson!),
            currentStoreId: null,
          },
          version: 0,
        }),
      );
    },
    [tokens.accessToken as string, tokens.refreshToken as string, JSON.stringify(session)],
  );
  return { person, context, page, problems };
}
