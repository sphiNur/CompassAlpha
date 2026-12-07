import { beforeEach, describe, expect, it } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';

// R2-ENG-1 (2026-10-31): the offline copy of the read queries. What must
// hold: only the listed procedures are kept, a copy is only ever restored
// for the same person + organisation (+ build) and only while fresh, and
// queries React Query forgot stay in the copy until they are too old.
import {
  MAX_AGE_MS,
  RESAVE_UNCHANGED_MS,
  cacheOwner,
  clearPersistedQueries,
  dropUnprovenCopy,
  isFreshEnough,
  isRestorable,
  mergeForSave,
  needsSave,
  procedureOf,
  restoreQueryCache,
  shouldPersistQuery,
  startQueryPersistence,
  OFFLINE_COPY_VERSION,
  type PersistedCache,
  type CacheStorage,
} from '../queryPersist';

const store = new Map<string, unknown>();
const kv: CacheStorage = {
  get: async <T,>(k: string) => store.get(k) as T | undefined,
  set: async (k, v) => void store.set(k, structuredClone(v)),
  remove: async (k) => void store.delete(k),
};

const key = (path: string, input: unknown = undefined) => [
  path.split('.'),
  { ...(input === undefined ? {} : { input }), type: 'query' },
];
// Saves are gathered for a second in the app; the tests save at once
// (delay 0) and let that timer run (review TEST3-02).
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  store.clear();
  await clearPersistedQueries(kv);
});

describe('which queries are kept', () => {
  it('reads the procedure out of a tRPC query key', () => {
    expect(procedureOf(key('run.get', { runId: 'r' }))).toBe('run.get');
    expect(procedureOf(['plain'])).toBeNull();
  });

  it('keeps the floor reads, not admin screens or the session check', () => {
    for (const p of [
      'order.todaySession',
      'order.todayBatches',
      'order.pendingList',
      'run.list',
      'run.get',
      'run.history',
      'settlement.get',
      'sales.list',
      'inventory.levels',
      'catalog.skus',
    ]) {
      expect(shouldPersistQuery(key(p))).toBe(true);
    }
    for (const p of ['admin.memberList', 'auth.me', 'system.recentLogs', 'platform.organizations']) {
      expect(shouldPersistQuery(key(p))).toBe(false);
    }
  });
});

describe('whose copy it is', () => {
  const now = 1_000_000_000_000;
  const saved = { owner: 'u1:o1', build: 'b1', savedAt: now - 1000 };

  it('is per user and organisation; nobody signed in keeps nothing', () => {
    expect(cacheOwner({ user: { id: 'u1' }, member: { orgId: 'o1' } })).toBe('u1:o1');
    expect(cacheOwner(null)).toBeNull();
  });

  it('is restored only for the same person and organisation, in the same shape, while fresh', () => {
    const v = OFFLINE_COPY_VERSION;
    const versioned = { ...saved, version: v };
    expect(isRestorable(versioned, 'u1:o1', v, now)).toBe(true);
    expect(isRestorable(versioned, 'u2:o1', v, now)).toBe(false);
    expect(isRestorable(versioned, 'u1:o2', v, now)).toBe(false);
    expect(isRestorable(versioned, null, v, now)).toBe(false);
    expect(isRestorable({ ...versioned, savedAt: now - MAX_AGE_MS - 1 }, 'u1:o1', v, now)).toBe(
      false,
    );
  });

  // P2-08 (2026-12): every deploy used to throw the copy away.
  it('a copy another build saved is restored; one of another shape is not', () => {
    const v = OFFLINE_COPY_VERSION;
    expect(isRestorable({ ...saved, build: 'another-build', version: v }, 'u1:o1', v, now)).toBe(
      true,
    );
    expect(isRestorable({ ...saved, version: v - 1 }, 'u1:o1', v, now)).toBe(false);
    expect(isRestorable({ ...saved, version: v + 1 }, 'u1:o1', v, now)).toBe(false);
    // Saved before versions existed: it was bound to its build.
    expect(isRestorable(saved, 'u1:o1', v, now)).toBe(false);
  });
});

describe('isFreshEnough', () => {
  it('keeps "today" answers only on the day they were loaded', () => {
    const now = new Date(2026, 9, 31, 7, 0).getTime();
    const lastNight = new Date(2026, 9, 30, 22, 0).getTime();
    const thisMorning = new Date(2026, 9, 31, 6, 30).getTime();
    expect(isFreshEnough(key('order.todaySession'), lastNight, now)).toBe(false);
    expect(isFreshEnough(key('order.todaySession'), thisMorning, now)).toBe(true);
    expect(isFreshEnough(key('sales.list'), lastNight, now)).toBe(false);
    // A run or the history keeps its date inside the data: last night's copy is fine.
    expect(isFreshEnough(key('run.get'), lastNight, now)).toBe(true);
    expect(isFreshEnough(key('run.get'), now - MAX_AGE_MS - 1, now)).toBe(false);
  });
});

describe('mergeForSave', () => {
  it('keeps forgotten queries until they are too old; memory wins', () => {
    const now = 10 * MAX_AGE_MS;
    const q = (hash: string, at: number, data: unknown) =>
      ({ queryHash: hash, queryKey: [hash], state: { dataUpdatedAt: at, data } }) as never;
    const prev = new Map([
      ['a', q('a', now - 1000, 'old a')],
      ['b', q('b', now - 2000, 'b')],
      ['c', q('c', now - MAX_AGE_MS - 1, 'too old')],
    ]);
    const out = mergeForSave(prev, [q('a', now, 'new a')], now);
    expect([...out.keys()].sort()).toEqual(['a', 'b']);
    expect((out.get('a') as { state: { data: unknown } }).state.data).toBe('new a');
  });
});

describe('save and restore', () => {
  // These run on the real clock (save and restore read Date.now()). That
  // is safe because every query here is outside TODAY_QUERIES and the
  // limit is 36 hours: midnight or a slow machine between the save and the
  // restore changes nothing. Day-bound queries are tested above, with
  // explicit times (TEST3-15).
  it('saves listed queries and restores them for the same owner only', async () => {
    let owner: string | null = 'u1:o1';
    const a = new QueryClient();
    const stop = startQueryPersistence(a, () => owner, kv, 0);
    a.setQueryData(key('run.list'), [{ id: 'r1' }]);
    a.setQueryData(key('admin.memberList'), ['secret']);
    await tick();
    stop();

    const same = new QueryClient();
    await restoreQueryCache(same, 'u1:o1', kv);
    expect(same.getQueryData(key('run.list'))).toEqual([{ id: 'r1' }]);
    expect(same.getQueryData(key('admin.memberList'))).toBeUndefined();
    // Restored data keeps its load time, so it is refetched when online.
    expect(same.getQueryState(key('run.list'))?.dataUpdatedAt).toBeGreaterThan(0);

    const other = new QueryClient();
    await restoreQueryCache(other, 'u2:o1', kv);
    expect(other.getQueryData(key('run.list'))).toBeUndefined();
    // A copy that is not theirs is deleted, not only skipped.
    expect(store.size).toBe(0);
    owner = null;
  });

  it('never carries one owner’s rows into another owner’s copy', async () => {
    let owner: string | null = 'u1:o1';
    const qc = new QueryClient();
    const stop = startQueryPersistence(qc, () => owner, kv, 0);
    qc.setQueryData(key('run.list'), ['org1 run']);
    await tick();
    // Organisation switch: the app clears the cache, then loads org 2.
    qc.clear();
    owner = 'u1:o2';
    qc.setQueryData(key('order.pendingList'), ['org2 order']);
    await tick();
    stop();

    const restored = new QueryClient();
    await restoreQueryCache(restored, 'u1:o2', kv);
    expect(restored.getQueryData(key('order.pendingList'))).toEqual(['org2 order']);
    expect(restored.getQueryData(key('run.list'))).toBeUndefined();
  });

  it('signing out deletes the copy', async () => {
    const qc = new QueryClient();
    const stop = startQueryPersistence(qc, () => 'u1:o1', kv, 0);
    qc.setQueryData(key('run.list'), ['x']);
    await tick();
    stop();
    expect(store.size).toBe(1);
    await clearPersistedQueries(kv);
    expect(store.size).toBe(0);
  });
});

// P2-08 (2026-12): the copy outlives a deploy. A change of shape nobody
// bumped OFFLINE_COPY_VERSION for shows as a page that fails to draw.
describe("another build's copy", () => {
  const STORAGE_KEY = 'queryCache:v1';
  /** Saves `run.list` and re-tags the copy as saved by `build`. */
  async function savedBy(build: string) {
    const qc = new QueryClient();
    const stop = startQueryPersistence(qc, () => 'u1:o1', kv, 0);
    qc.setQueryData(key('run.list'), [{ id: 'old shape' }]);
    qc.setQueryData(key('run.get', { runId: 'r' }), { id: 'r' });
    await tick();
    stop();
    const copy = (await kv.get<PersistedCache>(STORAGE_KEY))!;
    expect(copy.version).toBe(OFFLINE_COPY_VERSION);
    await kv.set(STORAGE_KEY, { ...copy, build });
    return copy;
  }

  it('is restored, and dropped once a page fails to draw', async () => {
    await savedBy('the-build-before');
    const qc = new QueryClient();
    await restoreQueryCache(qc, 'u1:o1', kv);
    expect(qc.getQueryData(key('run.list'))).toEqual([{ id: 'old shape' }]);
    // One of the two has been loaded again since the start.
    qc.setQueryData(key('run.get', { runId: 'r' }), { id: 'r', fresh: true });

    expect(dropUnprovenCopy()).toBe(true);
    // The restored answer is gone; the one the server sent since stays.
    expect(qc.getQueryData(key('run.list'))).toBeUndefined();
    expect(qc.getQueryData(key('run.get', { runId: 'r' }))).toEqual({ id: 'r', fresh: true });
    await tick();
    expect(store.size).toBe(0);
    // Once per start: a page that fails again is not retried for ever.
    expect(dropUnprovenCopy()).toBe(false);
  });

  it("this build's own copy is not suspected", async () => {
    const copy = await savedBy('whatever');
    await kv.set(STORAGE_KEY, copy);
    const qc = new QueryClient();
    await restoreQueryCache(qc, 'u1:o1', kv);
    expect(qc.getQueryData(key('run.list'))).toEqual([{ id: 'old shape' }]);
    expect(dropUnprovenCopy()).toBe(false);
    expect(qc.getQueryData(key('run.list'))).toEqual([{ id: 'old shape' }]);
  });

  it('a copy of another shape is thrown away unread', async () => {
    const copy = await savedBy('the-build-before');
    await kv.set(STORAGE_KEY, { ...copy, version: OFFLINE_COPY_VERSION - 1 });
    const qc = new QueryClient();
    await restoreQueryCache(qc, 'u1:o1', kv);
    expect(qc.getQueryData(key('run.list'))).toBeUndefined();
    await tick();
    expect(store.size).toBe(0);
    expect(dropUnprovenCopy()).toBe(false);
  });

  it('nothing restored: nothing to drop', () => {
    expect(dropUnprovenCopy()).toBe(false);
  });
});

describe('saving only what changed (P-4)', () => {
  it('needsSave: new query or new data saves; the same data only after a while', () => {
    const data = [{ id: 'r1' }];
    expect(needsSave(undefined, data, 1)).toBe(true);
    expect(needsSave({ data, at: 1 }, data, 6_001)).toBe(false);
    expect(needsSave({ data, at: 1 }, [{ id: 'r1' }], 6_001)).toBe(true);
    expect(needsSave({ data, at: 1 }, data, 1 + RESAVE_UNCHANGED_MS)).toBe(true);
  });

  it('a refetch that returns the same answer does not rewrite the copy', async () => {
    let writes = 0;
    const counting: CacheStorage = { ...kv, set: async (k, v) => { writes++; await kv.set(k, v); } };
    const qc = new QueryClient();
    const stop = startQueryPersistence(qc, () => 'u1:o1', counting, 0);
    qc.setQueryData(key('run.get', { runId: 'r' }), { items: [{ id: 'i1', qty: 1 }] });
    await tick();
    expect(writes).toBe(1);
    // Equal data: structural sharing keeps the old reference, no new write.
    qc.setQueryData(key('run.get', { runId: 'r' }), { items: [{ id: 'i1', qty: 1 }] });
    await tick();
    expect(writes).toBe(1);
    qc.setQueryData(key('run.get', { runId: 'r' }), { items: [{ id: 'i1', qty: 2 }] });
    await tick();
    expect(writes).toBe(2);
    stop();
  });
});

// Review MWD-09 (modern-web-guidance: batch-analytics-events): the waiting
// save also goes when the page is hidden, not only on `pagehide`, and
// only once when both come.
describe('saving when the page is hidden', () => {
  it('saves the waiting change on hidden, once, and not again on pagehide', async () => {
    const g = globalThis as { window?: unknown; document?: unknown };
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), {
      visibilityState: 'visible',
      querySelector: () => null,
    });
    g.window = win;
    g.document = doc;
    try {
      let writes = 0;
      const counting: CacheStorage = {
        ...kv,
        set: async (k, v) => {
          writes++;
          await kv.set(k, v);
        },
      };
      const qc = new QueryClient();
      // An hour's delay: only the hide can save in this test.
      const stop = startQueryPersistence(qc, () => 'u1:o1', counting, 3_600_000);
      qc.setQueryData(key('run.get', { runId: 'r' }), { items: [{ id: 'i1', qty: 1 }] });
      await tick();
      expect(writes).toBe(0);
      doc.dispatchEvent(new Event('visibilitychange')); // still visible
      expect(writes).toBe(0);
      doc.visibilityState = 'hidden';
      doc.dispatchEvent(new Event('visibilitychange'));
      await tick();
      expect(writes).toBe(1);
      win.dispatchEvent(new Event('pagehide'));
      await tick();
      expect(writes).toBe(1);
      stop();
    } finally {
      delete g.window;
      delete g.document;
    }
  });
});
