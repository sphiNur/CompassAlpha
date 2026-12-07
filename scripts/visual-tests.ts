/**
 * `pnpm test:visual`: the visual tests of the new interface (roadmap
 * P2-04; tests/e2e/playwright.visual.config.ts says what they are).
 *
 * Builds the web app and runs the tests inside the Playwright image of
 * the version this repository uses, so that the browser build and the
 * fonts are the same on every machine and in CI. Needs docker.
 *
 *   pnpm test:visual                    compare with the baselines
 *   pnpm test:visual --update           write new baselines (then review them)
 *   pnpm test:visual --dist <dir>       use a web app already built
 *   pnpm test:visual -g "screen: uz"    other arguments go to playwright
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = join(import.meta.dir, '..');

/** The image of the Playwright version the tests are written for. */
export function visualImage(root = ROOT): string {
  const pkg = JSON.parse(readFileSync(join(root, 'tests/e2e/package.json'), 'utf8')) as {
    devDependencies: Record<string, string>;
  };
  const version = pkg.devDependencies['@playwright/test'];
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`tests/e2e pins no exact @playwright/test version (found ${version})`);
  }
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

export interface VisualArgs {
  update: boolean;
  dist: string | null;
  rest: string[];
}

export function parseArgs(argv: string[]): VisualArgs {
  const out: VisualArgs = { update: false, dist: null, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--update') out.update = true;
    else if (arg === '--dist') out.dist = argv[++i] ?? null;
    else out.rest.push(arg);
  }
  return out;
}

/** The docker command: the repository at /work, the built app at /dist, as the calling user. */
export function dockerArgs(input: {
  root: string;
  dist: string;
  image: string;
  uid: number;
  gid: number;
  update: boolean;
  rest: string[];
}): string[] {
  return [
    'run',
    '--rm',
    '--ipc=host',
    '--network=none',
    '--user',
    `${input.uid}:${input.gid}`,
    '-e',
    'HOME=/tmp',
    '-e',
    'CI=1',
    '-e',
    'VISUAL_DIST=/dist',
    '-v',
    `${input.root}:/work`,
    '-v',
    `${input.dist}:/dist:ro`,
    '-w',
    '/work/tests/e2e',
    input.image,
    'node',
    'node_modules/@playwright/test/cli.js',
    'test',
    '-c',
    'playwright.visual.config.ts',
    ...(input.update ? ['--update-snapshots'] : []),
    ...input.rest,
  ];
}

if (import.meta.main) {
  const args = parseArgs(process.argv.slice(2));
  const run = (cmd: string, argv: string[], cwd = ROOT) =>
    spawnSync(cmd, argv, { stdio: 'inherit', cwd }).status ?? 1;

  let dist = args.dist ? resolve(args.dist) : null;
  if (!dist) {
    dist = mkdtempSync(join(tmpdir(), 'compass-visual-'));
    // The pictures are of the component preview, which a build has only
    // when asked (apps/web/src/lib/kitPreview.ts). A --dist given by the
    // caller must have been built the same way.
    process.env.VITE_ENABLE_KIT_PREVIEW = '1';
    const built = run('pnpm', [
      '--filter',
      '@compass/web',
      'exec',
      'vite',
      'build',
      '--outDir',
      dist,
      '--emptyOutDir',
      '--logLevel',
      'warn',
    ]);
    if (built !== 0) process.exit(built);
  }
  const { uid, gid } = userInfo();
  process.exit(
    run(
      'docker',
      dockerArgs({
        root: ROOT,
        dist,
        image: visualImage(),
        uid,
        gid,
        update: args.update,
        rest: args.rest,
      }),
    ),
  );
}
