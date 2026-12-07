/**
 * `pnpm test:visual` (roadmap P2-04): the image is the one of the pinned
 * Playwright version, CI runs the same script, and the baselines are
 * exactly the pictures the test takes.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { dockerArgs, parseArgs, visualImage } from '../visual-tests';

const ROOT = join(import.meta.dir, '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

describe('visual tests', () => {
  it('run in the image of the Playwright version the repository pins', () => {
    const e2e = JSON.parse(read('tests/e2e/package.json')).devDependencies['@playwright/test'];
    const root = JSON.parse(read('package.json')).devDependencies.playwright;
    expect(e2e).toBe(root);
    expect(visualImage()).toBe(`mcr.microsoft.com/playwright:v${e2e}-noble`);
  });

  it('read their arguments', () => {
    expect(parseArgs([])).toEqual({ update: false, dist: null, rest: [] });
    expect(parseArgs(['--update', '--dist', '/x', '-g', 'screen: uz'])).toEqual({
      update: true,
      dist: '/x',
      rest: ['-g', 'screen: uz'],
    });
  });

  it('start the browser as the calling user, without a network, on the built app', () => {
    const args = dockerArgs({
      root: '/repo',
      dist: '/built',
      image: 'img',
      uid: 1001,
      gid: 1002,
      update: true,
      rest: ['-g', 'x'],
    });
    expect(args.slice(0, 2)).toEqual(['run', '--rm']);
    expect(args).toContain('--network=none');
    expect(args[args.indexOf('--user') + 1]).toBe('1001:1002');
    expect(args).toContain('/repo:/work');
    expect(args).toContain('/built:/dist:ro');
    expect(args.slice(args.indexOf('img'))).toEqual([
      'img',
      'node',
      'node_modules/@playwright/test/cli.js',
      'test',
      '-c',
      'playwright.visual.config.ts',
      '--update-snapshots',
      '-g',
      'x',
    ]);
  });

  it('CI runs the same script', () => {
    const workflow = read('.github/workflows/ci.yml');
    expect(workflow).toContain('run: pnpm test:visual');
    expect(JSON.parse(read('package.json')).scripts['test:visual']).toBe(
      'bun run scripts/visual-tests.ts',
    );
  });

  it('there is a baseline for every picture the test takes, and no other', () => {
    const spec = read('tests/e2e/visual/kit-preview.visual.ts');
    const list = (name: string) =>
      [
        ...spec.match(new RegExp(`const ${name} = \\[([^\\]]+)\\]`))![1]!.matchAll(/[a-z0-9]+/g),
      ].map((m) => m[0]);
    const expected = ['parts', 'screen']
      .flatMap((view) =>
        list('LANGS').flatMap((lang) =>
          list('THEMES').flatMap((theme) =>
            list('WIDTHS').map((width) => `${view}-${lang}-${theme}-${width}.png`),
          ),
        ),
      )
      .sort();
    expect(expected.length).toBe(24);
    expect(readdirSync(join(ROOT, 'tests/e2e/visual/baseline')).sort()).toEqual(expected);
  });
});
