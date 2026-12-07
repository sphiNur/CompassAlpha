/**
 * The page tests of the new interface run apart from the unit tests
 * (scripts/page-tests.ts, roadmap P2-03). These keep that run from going
 * quiet: there are files for it, CI runs it, and no page test is named
 * so that the unit tests would pick it up without a DOM.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PAGE_TEST_PRELOAD, PAGE_TEST_ROOT, pageTestFiles } from '../page-tests.ts';

const ROOT = join(import.meta.dir, '..', '..');

function names(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? names(full) : [name];
  });
}

describe('page tests', () => {
  test('there are some, each a path bun test takes for a file', () => {
    const files = pageTestFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(file).toMatch(/^\.\/apps\/web\/src\/next\/.+\.page\.tsx$/);
      expect(existsSync(join(ROOT, file))).toBe(true);
    }
  });

  test('the file that puts up the DOM is there', () => {
    expect(existsSync(join(ROOT, PAGE_TEST_PRELOAD))).toBe(true);
  });

  test('none is named so that the unit tests would run it', () => {
    const mixed = names(join(ROOT, PAGE_TEST_ROOT)).filter((n) => /\.page\.(test|spec)\./.test(n));
    expect(mixed).toEqual([]);
  });

  test('CI runs them', () => {
    const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8');
    expect(ci).toContain('run: bun run scripts/page-tests.ts');
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['test:pages']).toBe('bun run scripts/page-tests.ts');
  });
});
