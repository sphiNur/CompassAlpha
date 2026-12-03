import { describe, expect, test } from 'bun:test';
import {
  compareTargets,
  dbTarget,
  describeTarget,
  sameDatabase,
  splitTargetMessage,
  type DbTarget,
} from '../migrateTarget';

const target = (over: Partial<DbTarget> = {}): DbTarget => ({
  host: 'localhost',
  port: '5433',
  database: 'compass_test_x',
  user: 'compass',
  ...over,
});

describe('dbTarget', () => {
  test('reads host, port, database and role', () => {
    expect(dbTarget('postgres://owner:secret@db.internal:6432/compass')).toEqual({
      host: 'db.internal',
      port: '6432',
      database: 'compass',
      user: 'owner',
    });
  });

  test('the default port and the loopback spellings read the same', () => {
    const a = dbTarget('postgres://u:p@localhost/compass_test_x');
    const b = dbTarget('postgresql://u:p@127.0.0.1:5432/compass_test_x?sslmode=disable');
    const c = dbTarget('postgres://u:p@[::1]:5432/compass_test_x');
    expect(a).toEqual({ host: 'localhost', port: '5432', database: 'compass_test_x', user: 'u' });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  test('decodes an escaped name', () => {
    expect(dbTarget('postgres://app%40x:p@h/my%20db')).toMatchObject({
      database: 'my db',
      user: 'app@x',
    });
  });

  test('null for what is not a postgres URL with a database', () => {
    expect(dbTarget('')).toBeNull();
    expect(dbTarget('not a url')).toBeNull();
    expect(dbTarget('mysql://u:p@h/db')).toBeNull();
    expect(dbTarget('postgres://u:p@h:5432/')).toBeNull();
  });
});

describe('describeTarget', () => {
  test('names the database, the server, the role and the variable, never the password', () => {
    const line = describeTarget(
      dbTarget('postgres://owner:hunter2@db.internal:6432/compass') as DbTarget,
      'DATABASE_URL_DIRECT',
    );
    expect(line).toBe(
      'database "compass" on db.internal:6432 as role "owner" (DATABASE_URL_DIRECT)',
    );
    expect(line).not.toContain('hunter2');
  });

  test('a URL without a role', () => {
    expect(describeTarget(target({ user: '' }), 'DATABASE_URL')).toBe(
      'database "compass_test_x" on localhost:5433 (DATABASE_URL)',
    );
  });
});

describe('compareTargets', () => {
  test('one variable only: nothing to compare', () => {
    expect(compareTargets(target(), null)).toEqual({ verdict: 'same' });
  });

  test('the same database under two roles is one target', () => {
    expect(compareTargets(target({ user: 'owner' }), target({ user: 'app' }))).toEqual({
      verdict: 'same',
    });
  });

  test('two database names are two databases', () => {
    const result = compareTargets(target({ database: 'compass' }), target());
    expect(result.verdict).toBe('different');
    expect(result).toMatchObject({
      reason: 'DATABASE_URL_DIRECT names database "compass", DATABASE_URL names "compass_test_x"',
    });
  });

  test('the same name behind another port or host is for the servers to settle', () => {
    expect(compareTargets(target({ port: '5432' }), target()).verdict).toBe('ask');
    expect(compareTargets(target({ host: 'db.internal' }), target()).verdict).toBe('ask');
  });
});

describe('sameDatabase', () => {
  const id = {
    database: 'compass',
    databaseOid: '16384',
    serverStartedAt: '2026-12-01 03:00:00+00',
  };

  test('equal when the server and the database are', () => {
    expect(sameDatabase(id, { ...id })).toBe(true);
  });

  test('another server with a database of the same name is another database', () => {
    expect(sameDatabase(id, { ...id, serverStartedAt: '2026-12-02 03:00:00+00' })).toBe(false);
    expect(sameDatabase(id, { ...id, databaseOid: '16385' })).toBe(false);
  });
});

test('the refusal says how to go on', () => {
  const message = splitTargetMessage(
    'DATABASE_URL_DIRECT names database "a", DATABASE_URL names "b"',
  );
  expect(message).toContain('MIGRATE_ALLOW_SPLIT_TARGET=1');
  expect(message).toContain('names database "a"');
});
