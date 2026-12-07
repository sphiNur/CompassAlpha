/**
 * Tiny promise-wrapped IndexedDB. We only need an object store for the
 * offline outbox (and later: cached run/order state for offline reads).
 *
 * Avoids `idb-keyval` to keep the bundle small and the contract explicit.
 */

const DB_NAME = 'compass';
const DB_VERSION = 1;

type CompassDb = IDBDatabase;

let dbPromise: Promise<CompassDb> | null = null;

/**
 * How long an open may wait for another tab to let go of an older version.
 * Every write waits on the open, so a blocked one must not hang them all.
 */
const OPEN_BLOCKED_MS = 5_000;

/**
 * The shared connection, opened on first use.
 *
 * COREWEB2-04 (2026-11-09): a failed open was cached, and so was a
 * connection the browser had closed (iOS WebKit after a long time in the
 * background: "Connection to Indexed Database server lost"). Every later
 * call failed until the page was reloaded, and queued writes with it. A
 * failed open is now forgotten, and so is a connection that closes or that
 * another tab needs to upgrade: the next call opens a fresh one. An open
 * that another tab blocks fails after OPEN_BLOCKED_MS.
 */
function open(): Promise<CompassDb> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB not available'));
  }
  const opening = new Promise<CompassDb>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    let blocked: ReturnType<typeof setTimeout> | undefined;
    let gaveUp = false;
    req.onblocked = () => {
      blocked ??= setTimeout(() => {
        gaveUp = true;
        reject(new Error('IndexedDB open blocked'));
      }, OPEN_BLOCKED_MS);
    };
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'clientSeq', autoIncrement: false });
      }
      if (!db.objectStoreNames.contains('keyval')) {
        db.createObjectStore('keyval');
      }
    };
    req.onsuccess = () => {
      clearTimeout(blocked);
      const db = req.result;
      // Unblocked after this open gave up: the next call opens its own.
      if (gaveUp) {
        db.close();
        return;
      }
      db.onclose = () => forget(opening);
      db.onversionchange = () => {
        db.close();
        forget(opening);
      };
      resolve(db);
    };
    req.onerror = () => {
      clearTimeout(blocked);
      reject(req.error);
    };
  });
  dbPromise = opening;
  opening.catch(() => forget(opening));
  return opening;
}

/** Drop the cached connection, unless a newer one replaced it already. */
function forget(connection: Promise<CompassDb>): void {
  if (dbPromise === connection) dbPromise = null;
}

async function tx(
  store: 'outbox' | 'keyval',
  mode: IDBTransactionMode,
): Promise<IDBObjectStore> {
  const connection = open();
  const db = await connection;
  try {
    return db.transaction(store, mode).objectStore(store);
  } catch {
    // The connection went away without saying so (InvalidStateError):
    // try once more on a fresh one.
    forget(connection);
    return (await open()).transaction(store, mode).objectStore(store);
  }
}

export interface OutboxEntry<P = unknown> {
  clientSeq: number;
  procedure: string;
  input: P;
  enqueuedAt: number;
  retries: number;
  /**
   * Stable idempotency key shared with the original (failed) attempt (H2).
   * When present, the replay sends it so the server dedupes a request it
   * already committed but whose response was lost. Optional: procedures
   * that aren't server-idempotent leave it unset.
   */
  idempotencyKey?: string;
  /**
   * Who queued this write. Replay runs under whoever is signed in at the
   * time, so an entry is only replayed for its own author. Absent on
   * entries queued before this field existed.
   */
  ownerUserId?: string;
  /**
   * The organisation the write was made in (COREWEB2-03). One person can
   * belong to several, and a replay runs under the session's current one,
   * where the write's ids do not exist. Absent on entries queued before
   * this field existed.
   */
  ownerOrgId?: string;
  /** When the last failed replay that counted toward the retry cap ran,
   *  or the last one the server answered "later" to (`waits`). */
  lastAttemptAt?: number;
  /**
   * How many times in a row the server said "later" to this write (rate
   * limit, time-out, a gateway that could not reach it). Only spaces the
   * tries out; never a reason to hold or drop the write (P2-08, 2026-12).
   */
  waits?: number;
  /**
   * Set when replay stopped trying this write on its own (P2-08): it is
   * kept, out of the line, and shown as not sent until the person retries
   * or discards it. Before, such a write was deleted.
   */
  heldAt?: number;
  /**
   * Why it is held: `failing`, it failed every try (the server broke on
   * it, or something in front of the server refused it); `after-refusal`,
   * an earlier write to the same thing was refused, so the person decides
   * what becomes of this one.
   */
  heldWhy?: 'failing' | 'after-refusal';
}

export const outbox = {
  async add(entry: OutboxEntry): Promise<void> {
    const store = await tx('outbox', 'readwrite');
    await req(store.put(entry));
  },
  async list(): Promise<OutboxEntry[]> {
    const store = await tx('outbox', 'readonly');
    return req(store.getAll() as IDBRequest<OutboxEntry[]>);
  },
  async remove(clientSeq: number): Promise<void> {
    const store = await tx('outbox', 'readwrite');
    await req(store.delete(clientSeq));
  },
  async size(): Promise<number> {
    const store = await tx('outbox', 'readonly');
    return req(store.count());
  },
  async clear(): Promise<void> {
    const store = await tx('outbox', 'readwrite');
    await req(store.clear());
  },
};

export const keyval = {
  async get<T>(key: string): Promise<T | undefined> {
    const store = await tx('keyval', 'readonly');
    return req(store.get(key) as IDBRequest<T | undefined>);
  },
  async set<T>(key: string, value: T): Promise<void> {
    const store = await tx('keyval', 'readwrite');
    await req(store.put(value, key));
  },
  async remove(key: string): Promise<void> {
    const store = await tx('keyval', 'readwrite');
    await req(store.delete(key));
  },
};

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/**
 * Hands out outbox ids: increasing, never the same one twice, persisted
 * so a reload carries on above the last one.
 *
 * Review COREWEB2-01 (2026-11-09): the old version read the shared counter
 * back AFTER awaiting its own write, so two writes queued at the same
 * moment (a reconnect, the app coming back to the front) could both get
 * the later number. `outbox.add` is a put, so the second replaced the
 * first, after the screen had already said "saved offline". The number
 * is now taken before any await, and the first load is shared.
 */
export function createSeq(
  store: { load: () => Promise<number | undefined>; save: (n: number) => Promise<void> },
  now: () => number = Date.now,
): () => Promise<number> {
  let last: number | null = null;
  let loading: Promise<void> | null = null;
  return async () => {
    if (last === null) {
      loading ??= store.load().then(
        (persisted) => {
          last ??= persisted ?? now();
        },
        (err: unknown) => {
          loading = null;
          throw err;
        },
      );
      await loading;
    }
    const seq = (last ?? now()) + 1;
    last = seq;
    await store.save(seq);
    return seq;
  };
}

export const nextSeq = createSeq({
  load: () => keyval.get<number>('outbox:nextSeq'),
  save: (n) => keyval.set('outbox:nextSeq', n),
});
