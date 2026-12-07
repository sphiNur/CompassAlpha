/**
 * `pnpm test:pages`: the page tests of the new interface (roadmap P2-03).
 *
 * A page test draws components in a DOM (happy-dom) and taps them. They
 * are the files named `*.page.tsx` under apps/web/src/next/, and run
 * here, apart from the unit tests: with the DOM put up before anything
 * is loaded, and every file with fresh modules (`--isolate`). The reason
 * is in apps/web/src/next/testing/dom.ts. Extra arguments go to
 * `bun test` (`pnpm test:pages -t "bar"`).
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dir, '..');
export const PAGE_TEST_ROOT = 'apps/web/src/next';
export const PAGE_TEST_PRELOAD = `./${PAGE_TEST_ROOT}/testing/dom.ts`;

/** Every page test, as a path `bun test` takes for a file (it starts with "./"). */
export function pageTestFiles(dir = join(ROOT, PAGE_TEST_ROOT)): string[] {
  return readdirSync(dir)
    .flatMap((name) => {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return pageTestFiles(full);
      return name.endsWith('.page.tsx') ? [`./${relative(ROOT, full)}`] : [];
    })
    .sort();
}

if (import.meta.main) {
  const files = pageTestFiles();
  if (files.length === 0) {
    console.error(`no page test (*.page.tsx) under ${PAGE_TEST_ROOT}`);
    process.exit(1);
  }
  const run = spawnSync(
    'bun',
    ['test', '--isolate', '--preload', PAGE_TEST_PRELOAD, ...files, ...process.argv.slice(2)],
    { stdio: 'inherit', cwd: ROOT, env: { ...process.env, NODE_ENV: 'test' } },
  );
  process.exit(run.status ?? 1);
}
