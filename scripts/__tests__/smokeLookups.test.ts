/**
 * The browser smokes gate every deploy. Until 2026-12 they found elements
 * by their English words and expected one exact bar, so any change of copy
 * or of navigation failed a deploy, and only the super admin was walked
 * (roadmap P2-01). These tests keep them as they are now: no lookup by
 * copy, every test id they use still in the app, and the personas built
 * from the built-in roles.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BUILTIN_ROLES } from '../../packages/db/src/seed-data.ts';
import { SMOKE_PERSONAS, fakeSession, smokeSession } from '../lib/smokeHarness.ts';

const ROOT = join(import.meta.dir, '..', '..');
const SMOKES = ['scripts/browser-smoke.ts', 'scripts/browser-smoke-deep.ts'];
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/** Comments say what a check is about in words; only the code is checked. */
const code = (source: string) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (/\.tsx?$/.test(name)) out.push(readFileSync(path, 'utf8'));
  }
  return out;
}

describe('the browser smokes do not read copy', () => {
  const lookupsByCopy = [
    /getByText\(/,
    /getByRole\(/,
    /getByLabel\(/,
    /getByPlaceholder\(/,
    /getByTitle\(/,
    /hasText/,
    /:has-text\(/,
    /text=/,
    /\[placeholder=/,
    /\[aria-label=/,
    /document\.body\.innerText/,
  ];

  for (const path of SMOKES) {
    test(path, () => {
      const source = code(read(path));
      for (const pattern of lookupsByCopy) expect(source).not.toMatch(pattern);
    });
  }

  test('the bar is not compared with a fixed list of items or words', () => {
    for (const path of SMOKES) {
      const source = code(read(path));
      expect(source).not.toMatch(/JSON\.stringify\(bar(Keys|Words)\)\s*===/);
    }
  });
});

describe('every test id the smokes use is in the app', () => {
  const app = [
    ...sources(join(ROOT, 'apps/web/src')),
    ...sources(join(ROOT, 'packages/ui/src')),
  ].join('\n');
  // An id is written whole, or built from a fixed prefix and a key.
  const has = (id: string) => {
    if (app.includes(`"${id}"`) || app.includes(`'${id}'`)) return true;
    for (let cut = id.lastIndexOf('-'); cut > 0; cut = id.lastIndexOf('-', cut - 1)) {
      if (app.includes(`\`${id.slice(0, cut + 1)}\${`)) return true;
    }
    return false;
  };

  const used = new Set<string>();
  for (const path of [...SMOKES, 'scripts/lib/smokeHarness.ts']) {
    const source = code(read(path));
    for (const m of source.matchAll(/tid\(\s*'([a-z0-9-]+)'\s*\)/g)) used.add(m[1]!);
    for (const m of source.matchAll(/data-testid="([a-z0-9-]+)"/g)) used.add(m[1]!);
  }

  test('there are ids to check', () => {
    expect(used.size).toBeGreaterThan(20);
  });

  for (const id of [...used].sort()) {
    test(id, () => {
      expect(has(id)).toBe(true);
    });
  }
});

describe('smoke personas', () => {
  test('the super admin, a store manager, store staff and a purchaser', () => {
    expect([...SMOKE_PERSONAS]).toEqual(['super', 'manager', 'staff', 'purchaser']);
    expect(smokeSession('super')).toBe(fakeSession);
  });

  for (const persona of ['manager', 'staff', 'purchaser'] as const) {
    test(`${persona} holds what the built-in role grants, in the one store`, () => {
      const role = BUILTIN_ROLES.find((r) => r.slug === persona)!;
      const session = smokeSession(persona);
      expect(session.permissions).toEqual([...role.permissions]);
      expect(session.storePermissions).toEqual({ 'store-1': [...role.permissions] });
      expect(session.roleSlugs).toEqual([persona]);
      // A member of no store sees only the "no store yet" page.
      expect(session.stores).toHaveLength(1);
      expect(session.permissions).not.toContain('org.admin');
    });
  }

  test('only the manager administers the store', () => {
    expect(smokeSession('manager').adminStoreIds).toEqual(['store-1']);
    expect(smokeSession('staff').adminStoreIds).toEqual([]);
    expect(smokeSession('purchaser').adminStoreIds).toEqual([]);
  });
});
