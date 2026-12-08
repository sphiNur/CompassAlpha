/**
 * Offline reads (R2-ENG-1 / R2-SHL-2, 2026-10-31).
 *
 * sw.js brings the shell back on an offline reload, but React Query's
 * cache lived only in memory: the buyer at the market who reloaded with
 * no signal saw spinners, "network error" and fake empty totals under a
 * banner promising "the last loaded content". This keeps a copy of the
 * read queries a person needs on the floor (today's order and batches,
 * the run and its purchase list, approvals, history, the day's
 * settlement and sales, stock) in IndexedDB and puts it back on start.
 *
 * Rules:
 *   - only the procedures in PERSISTED_QUERIES, only successful data,
 *     nothing older than MAX_AGE_MS;
 *   - tagged with its owner (user + organisation) and the version of the
 *     answers' shape (OFFLINE_COPY_VERSION); a copy that belongs to
 *     someone else, another organisation or another shape is thrown away
 *     unread, and signing out or switching organisation deletes it;
 *   - a copy saved by another build of the app is shown, and dropped the
 *     moment a page fails to draw (dropUnprovenCopy);
 *   - writes never come from here — the outbox does that.
 */
import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query';

type DehydratedQuery = DehydratedState['queries'][number];

/** Where the copy lives; the IndexedDB keyval store in the app, a map in tests. */
export interface CacheStorage {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}
import { keyval } from './idb';
import { runningBuildId } from './build';
import type { QueryPath } from './trpcPaths';

const STORAGE_KEY = 'queryCache:v1';

/**
 * The version of the shape of the persisted answers (P2-08, 2026-12).
 *
 * The copy used to be bound to the build: every deploy threw it away, so
 * the first start after one had no "last loaded content" to draw, online
 * or offline, and there are several deploys on a working day. Most
 * deploys do not change what these answers look like.
 *
 * BUMP THIS when a deploy changes the answer of a query in
 * PERSISTED_QUERIES so that a page could not be drawn from an older copy:
 * a field the page reads was added, renamed, removed or changed type. A
 * field nobody reads from an old copy, or a new optional one the page
 * reads with a fallback, needs no bump.
 *
 * A change that was missed is caught at run time: see dropUnprovenCopy.
 *
 * 2: 2026-12-08, the interface went back to the release of 2026-11-26
 * and the answers with it; copies saved by the later release are dropped.
 */
export const OFFLINE_COPY_VERSION = 2;
/** A copy older than this is not shown: a day's work, plus a night. */
export const MAX_AGE_MS = 36 * 60 * 60 * 1000;
/** Coalesce a burst of query updates into one IndexedDB write. */
const SAVE_DELAY_MS = 1_000;
/**
 * A refetch that returned the same data (TanStack keeps the old reference)
 * does not need a new IndexedDB write — except now and then, so the saved
 * load time does not fall behind MAX_AGE_MS / the "today" rule while a
 * screen keeps polling unchanged data.
 */
export const RESAVE_UNCHANGED_MS = 10 * 60 * 1000;

/** Does this successful fetch need a save? P-4 (2026-10-31). */
export function needsSave(
  prev: { data: unknown; at: number } | undefined,
  data: unknown,
  at: number,
): boolean {
  return !prev || prev.data !== data || at - prev.at >= RESAVE_UNCHANGED_MS;
}

/**
 * tRPC procedures whose last answer is worth keeping for an offline
 * start. Lookups the pages need to draw those answers (products, stores,
 * categories, suppliers, dishes) are included; admin screens are not.
 * Each name is checked against the API's queries (review COREWEB2-29): a
 * renamed one fails type-check instead of quietly no longer being saved.
 */
export const PERSISTED_QUERIES: ReadonlySet<string> = new Set<QueryPath>([
  'catalog.skus',
  'catalog.stores',
  'catalog.categories',
  'catalog.suppliers',
  'system.appConfig',
  // S2 (2026-11-13): the badges, and the Review landing on a cold start.
  'nav.counts',
  'order.todaySession',
  'order.todayBatches',
  'order.pendingList',
  'order.sessionDetail',
  'order.extrasSuggestions',
  'run.list',
  'run.get',
  // Review ORD-26 (2026-11): the order page's banner for an order in a run.
  'run.storeProgress',
  'run.history',
  'run.historyDetail',
  'run.expenseTemplates',
  'settlement.businessDate',
  'settlement.get',
  'settlement.recent',
  'settlement.wageRoster',
  'settlement.expenseTemplates',
  'sales.list',
  'sales.summary',
  'dishes.list',
  'inventory.levels',
  'inventory.recentMovements',
]);

/**
 * Answers that mean "today" on the server (today's order and batches, the
 * business date, today's sales). A copy from an earlier day would show
 * yesterday's batch as today's — and an edit made on it would queue for
 * the wrong day — so these are restored only on the day they were loaded
 * (device time; staff phones run in the organisation's time zone).
 */
export const TODAY_QUERIES: ReadonlySet<string> = new Set<QueryPath>([
  'order.todaySession',
  'order.todayBatches',
  'order.extrasSuggestions',
  'settlement.businessDate',
  'sales.list',
  'sales.summary',
]);

/** Is a copy of `queryKey` loaded at `loadedAt` still fit to show at `now`? */
export function isFreshEnough(queryKey: readonly unknown[], loadedAt: number, now: number): boolean {
  if (now - loadedAt > MAX_AGE_MS) return false;
  const proc = procedureOf(queryKey);
  if (proc === null || !TODAY_QUERIES.has(proc)) return true;
  const a = new Date(loadedAt);
  const b = new Date(now);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** `[['run','get'], { input, type }]` → 'run.get'. */
export function procedureOf(queryKey: readonly unknown[]): string | null {
  const path = queryKey[0];
  if (!Array.isArray(path) || !path.every((p) => typeof p === 'string')) return null;
  return path.join('.');
}

export function shouldPersistQuery(queryKey: readonly unknown[]): boolean {
  const proc = procedureOf(queryKey);
  return proc !== null && PERSISTED_QUERIES.has(proc);
}

/** Whose cache this is. Null while nobody is signed in: nothing is kept. */
export function cacheOwner(
  session: { user: { id: string }; member: { orgId: string } } | null | undefined,
): string | null {
  if (!session) return null;
  return `${session.user.id}:${session.member.orgId}`;
}

/**
 * What was saved last, by query hash, and for whom. A query React Query
 * dropped from memory (gcTime, five minutes after its page closed) stays
 * in the saved copy until it is too old: the history opened this morning
 * is still there for an offline reload this afternoon.
 */
let remembered = new Map<string, DehydratedQuery>();
let rememberedOwner: string | null = null;

/** Merge what is in memory now over what was saved before, dropping the old. */
export function mergeForSave(
  previous: ReadonlyMap<string, DehydratedQuery>,
  current: readonly DehydratedQuery[],
  now: number,
): Map<string, DehydratedQuery> {
  const out = new Map<string, DehydratedQuery>();
  for (const [hash, q] of previous) {
    if (isFreshEnough(q.queryKey, q.state.dataUpdatedAt, now)) out.set(hash, q);
  }
  for (const q of current) out.set(q.queryHash, q);
  return out;
}

export interface PersistedCache {
  owner: string;
  /** The build that saved it. Another build's copy is shown, but unproven. */
  build: string;
  /** OFFLINE_COPY_VERSION when it was saved. Absent on a copy from before P2-08. */
  version?: number;
  savedAt: number;
  state: DehydratedState;
}

/**
 * May this saved copy be shown to `owner` right now? Its answers must
 * have the shape this build draws (`version`); which build saved it does
 * not matter any more. A copy from before versions existed was bound to
 * its build, and is not shown.
 */
export function isRestorable(
  saved: Pick<PersistedCache, 'owner' | 'build' | 'version' | 'savedAt'> | undefined | null,
  owner: string | null,
  version: number,
  now: number,
): boolean {
  if (!saved || !owner) return false;
  if (saved.owner !== owner || saved.version !== version) return false;
  return now - saved.savedAt <= MAX_AGE_MS;
}

/**
 * Set while the copy put back at start was saved by another build and no
 * page has failed on it: its answers are taken to have the shape this
 * build draws, on the word of OFFLINE_COPY_VERSION.
 */
let unproven: { queryClient: QueryClient; storage: CacheStorage } | null = null;

/**
 * A page failed to draw. If the copy on screen came from another build,
 * the copy is the first suspect (a change of shape nobody bumped the
 * version for): forget it, drop the restored answers that have not been
 * loaded again since, and say so, so the page can be drawn once more from
 * what the server sends. True at most once per start.
 */
export function dropUnprovenCopy(): boolean {
  if (!unproven) return false;
  const { queryClient, storage } = unproven;
  unproven = null;
  for (const saved of remembered.values()) {
    const live = queryClient.getQueryCache().get(saved.queryHash);
    if (live && live.state.dataUpdatedAt === saved.state.dataUpdatedAt) {
      queryClient.removeQueries({ queryKey: saved.queryKey, exact: true });
    }
  }
  void clearPersistedQueries(storage);
  return true;
}

/** The running deploy (index.html's build meta); 'dev' without one. */
export function runningBuild(): string {
  return runningBuildId() ?? 'dev';
}

/**
 * Put back the saved copy for `owner`, if there is a usable one. Data
 * keeps its original `dataUpdatedAt`, so it is stale at once: online it
 * is refetched on mount, offline it stays on screen with its age shown.
 */
export async function restoreQueryCache(
  queryClient: QueryClient,
  owner: string | null,
  storage: CacheStorage = keyval,
): Promise<void> {
  if (!owner) return;
  let saved: PersistedCache | undefined;
  try {
    saved = await storage.get<PersistedCache>(STORAGE_KEY);
  } catch {
    return; // IndexedDB unavailable: start empty, as before
  }
  if (!saved) return;
  const now = Date.now();
  if (!isRestorable(saved, owner, OFFLINE_COPY_VERSION, now)) {
    void clearPersistedQueries(storage);
    return;
  }
  const queries = saved.state.queries.filter(
    (q) => shouldPersistQuery(q.queryKey) && isFreshEnough(q.queryKey, q.state.dataUpdatedAt, now),
  );
  hydrate(queryClient, { mutations: [], queries });
  remembered = new Map(queries.map((q) => [q.queryHash, q]));
  rememberedOwner = owner;
  unproven = saved.build === runningBuild() ? null : { queryClient, storage };
}

export async function clearPersistedQueries(storage: CacheStorage = keyval): Promise<void> {
  remembered = new Map();
  rememberedOwner = null;
  unproven = null;
  try {
    await storage.remove(STORAGE_KEY);
  } catch {
    /* IndexedDB unavailable: nothing was saved */
  }
}

/**
 * Keep saving the persisted queries as they change, for whoever
 * `getOwner` names at the time. Changes are gathered for `saveDelayMs`
 * and saved once; tests pass 0 rather than wait out a second each time
 * (review TEST3-02). Returns the unsubscribe.
 */
export function startQueryPersistence(
  queryClient: QueryClient,
  getOwner: () => string | null,
  storage: CacheStorage = keyval,
  saveDelayMs: number = SAVE_DELAY_MS,
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    timer = null;
    const owner = getOwner();
    if (!owner) return;
    const now = Date.now();
    const current = dehydrate(queryClient, {
      shouldDehydrateMutation: () => false,
      shouldDehydrateQuery: (q) =>
        q.state.status === 'success' &&
        q.state.data !== undefined &&
        now - q.state.dataUpdatedAt <= MAX_AGE_MS &&
        shouldPersistQuery(q.queryKey),
    });
    // Another person or organisation: never carry the previous one's rows.
    if (rememberedOwner !== owner) remembered = new Map();
    remembered = mergeForSave(remembered, current.queries, now);
    rememberedOwner = owner;
    const state: DehydratedState = { mutations: [], queries: [...remembered.values()] };
    const entry: PersistedCache = {
      owner,
      build: runningBuild(),
      version: OFFLINE_COPY_VERSION,
      savedAt: now,
      state,
    };
    void storage.set(STORAGE_KEY, entry).catch(() => {
      /* quota or IndexedDB unavailable: offline reads just won't have it */
    });
  };
  const schedule = () => {
    if (timer === null) timer = setTimeout(save, saveDelayMs);
  };
  // Per query: the data last scheduled for saving, and when it loaded.
  // A 6 s poll returning the same answer used to rewrite the whole copy
  // every time.
  const scheduled = new Map<string, { data: unknown; at: number }>();
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'removed') {
      scheduled.delete(event.query.queryHash);
      return;
    }
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    if (!shouldPersistQuery(event.query.queryKey)) return;
    const { data, dataUpdatedAt } = event.query.state;
    if (!needsSave(scheduled.get(event.query.queryHash), data, dataUpdatedAt)) return;
    scheduled.set(event.query.queryHash, { data, at: dataUpdatedAt });
    schedule();
  });
  // Closing the app inside the coalescing window must not lose the copy.
  const onHide = () => {
    if (timer !== null) {
      clearTimeout(timer);
      save();
    }
  };
  // Review MWD-09 (modern-web-guidance: batch-analytics-events): hidden
  // is the end-of-session signal; Telegram's WebViews often freeze or end
  // a backgrounded Mini App without a `pagehide`. Both call onHide, which
  // saves only while a save is waiting, so the two never save twice.
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') onHide();
  };
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  if (hasWindow) window.addEventListener('pagehide', onHide);
  if (hasDocument) document.addEventListener('visibilitychange', onVisibility);
  return () => {
    unsubscribe();
    if (hasWindow) window.removeEventListener('pagehide', onHide);
    if (hasDocument) document.removeEventListener('visibilitychange', onVisibility);
    if (timer !== null) clearTimeout(timer);
  };
}
