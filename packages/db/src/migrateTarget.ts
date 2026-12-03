/**
 * Which database a migration run is about to change, and whether it is the
 * one the app reads.
 *
 * The runner takes `DATABASE_URL_DIRECT` before `DATABASE_URL`. A checkout
 * whose `.env` still carried the first one migrated the shared development
 * database while the command line named a throwaway one in the second, and
 * nothing on the screen said so. The run now prints its target first, and
 * refuses when the two variables name different databases.
 *
 * Pure functions: `migrate.ts` does the connecting and the printing.
 */

/** The parts of a connection string that say where it leads. No password. */
export interface DbTarget {
  host: string;
  port: string;
  database: string;
  user: string;
}

/** What a server says about itself; equal for two connections to one database. */
export interface DbIdentity {
  database: string;
  databaseOid: string;
  serverStartedAt: string;
}

/** Set to `1` to migrate although the two variables name different databases. */
export const ALLOW_SPLIT_TARGET = 'MIGRATE_ALLOW_SPLIT_TARGET';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Where a `postgres://` URL leads, or null when it cannot be read as one. */
export function dbTarget(url: string): DbTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') return null;
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!database) return null;
  const host = parsed.hostname.toLowerCase();
  return {
    host: LOOPBACK.has(host) ? 'localhost' : host,
    port: parsed.port || '5432',
    database,
    user: decodeURIComponent(parsed.username),
  };
}

/** One line for the log: database, server and role, never the password. */
export function describeTarget(target: DbTarget, source: string): string {
  const role = target.user ? ` as role "${target.user}"` : '';
  return `database "${target.database}" on ${target.host}:${target.port}${role} (${source})`;
}

export type TargetComparison =
  /** One variable, or both lead to the same place: nothing to check. */
  | { verdict: 'same' }
  /** The database names differ: two databases, whatever the server. */
  | { verdict: 'different'; reason: string }
  /** Same name behind a different host or port: only the servers can tell. */
  | { verdict: 'ask'; reason: string };

/**
 * Compares the target of the run (`direct`) with what the app reads
 * (`app`). The roles may differ: the app runs as a role that owns nothing.
 */
export function compareTargets(direct: DbTarget, app: DbTarget | null): TargetComparison {
  if (!app) return { verdict: 'same' };
  if (direct.database !== app.database) {
    return {
      verdict: 'different',
      reason: `DATABASE_URL_DIRECT names database "${direct.database}", DATABASE_URL names "${app.database}"`,
    };
  }
  if (direct.host !== app.host || direct.port !== app.port) {
    return {
      verdict: 'ask',
      reason: `DATABASE_URL_DIRECT leads to ${direct.host}:${direct.port}, DATABASE_URL to ${app.host}:${app.port}`,
    };
  }
  return { verdict: 'same' };
}

/** Two connections reached the same database of the same running server. */
export function sameDatabase(a: DbIdentity, b: DbIdentity): boolean {
  return (
    a.database === b.database &&
    a.databaseOid === b.databaseOid &&
    a.serverStartedAt === b.serverStartedAt
  );
}

/** What to tell the person whose run was refused. */
export function splitTargetMessage(reason: string): string {
  return [
    `The run would change one database while the app reads another: ${reason}.`,
    'Set DATABASE_URL_DIRECT and DATABASE_URL to the same database',
    `(a copied .env is the usual cause), or set ${ALLOW_SPLIT_TARGET}=1 to migrate anyway.`,
  ].join(' ');
}
