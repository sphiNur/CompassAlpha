/**
 * N9 (2026-10-30): the deploy keeps the live release before extracting
 * over it and can put it back (`deploy.ts --rollback`), and ssh/scp check
 * the server's host key against the key pinned in the repo.
 *
 * The snapshot / restore scripts are run for real with bash and the local
 * tar against a scratch tree laid out like /home/ubuntu/compass-alpha.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  readdirSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BACKUP_MAX_AGE_SECONDS,
  INCOMPLETE_MARKER,
  RELEASE_FILES,
  RELEASE_TOP,
  backupHealthScript,
  backupProblem,
  clearIncompleteScript,
  databaseUrlLines,
  describeSnapshotScript,
  devBypassFiles,
  devBypassScript,
  extractScript,
  hostName,
  knownHostsFile,
  localReadyScript,
  localReadyVerdict,
  markIncompleteScript,
  meetsVersionRange,
  pendingMigrationTags,
  pinnedToolchain,
  productionEnvProblems,
  productionEnvScript,
  remoteCommand,
  remoteStepError,
  restoreScript,
  rlsRoleProblem,
  serverLimitSecs,
  snapshotScript,
  sshOptions,
  staleWorkspacesScript,
  stageSeedScript,
  swapWebBundleScript,
  toolchainProblems,
  toolchainScript,
  workerSettingsScript,
  WORKSPACE_GLOBS,
  unitsScript,
  OPTIONAL_UNITS,
} from '../lib/deployRemote';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function bash(script: string) {
  return spawnSync('bash', ['-c', script], { encoding: 'utf8' });
}
/**
 * Whether `tool` is on PATH (review TEST4-19, 2026-11). The tests that run
 * it skip without it, and this says so, instead of a minimal image either
 * failing them or dropping them unseen.
 */
function installed(tool: string, skipped: string): boolean {
  if (bash(`command -v ${tool}`).status === 0) return true;
  console.warn(`${tool} is not installed: skipping ${skipped}`);
  return false;
}
function put(base: string, rel: string, body: string) {
  mkdirSync(dirname(join(base, rel)), { recursive: true });
  writeFileSync(join(base, rel), body);
}
function read(base: string, rel: string) {
  return readFileSync(join(base, rel), 'utf8');
}

/** A live tree as the previous deploy left it. */
function liveTree() {
  const home = mkdtempSync(join(tmpdir(), 'deploy-remote-'));
  dirs.push(home);
  const app = join(home, 'compass-alpha');
  put(app, 'apps/api/src/main.ts', 'old api');
  put(app, 'apps/web/dist/index.html', 'old html');
  put(app, 'apps/web/dist/build-id.txt', 'aaaaaaaaaaaa');
  put(app, 'apps/web/dist/assets/index-OLD.js', 'old js');
  put(app, 'apps/web/dist.prev/index.html', 'older html');
  put(app, 'pnpm-lock.yaml', 'old lock');
  put(app, 'node_modules/dep/index.js', 'dep');
  put(app, '.env', 'DATABASE_URL=server-secret');
  put(app, 'apps/web/.env', 'VITE_X=server');
  return { home, app, prev: join(home, 'compass-alpha.prev.tar.gz') };
}

/** What the next deploy does to that tree. */
function deployOver(app: string) {
  put(app, 'apps/api/src/main.ts', 'new api');
  put(app, 'apps/api/src/onlyInNew.ts', 'new file');
  put(app, 'pnpm-lock.yaml', 'new lock');
  rmSync(join(app, 'apps/web/dist.prev'), { recursive: true, force: true });
  bash(`cd "${app}/apps/web" && mv dist dist.prev`);
  put(app, 'apps/web/dist/index.html', 'new html');
  put(app, 'apps/web/dist/build-id.txt', 'bbbbbbbbbbbb');
  put(app, 'apps/web/dist/assets/index-NEW.js', 'new js');
  put(app, '.env', 'DATABASE_URL=server-secret-rotated');
}

describe('rollback snapshot', () => {
  test('snapshot, deploy over, restore: the old release is back, server .env untouched', () => {
    const { app, prev } = liveTree();
    const snap = bash(snapshotScript(app, prev));
    expect(snap.status).toBe(0);
    expect(snap.stdout).toContain('kept aaaaaaaaaaaa');
    expect(existsSync(`${prev}.tmp`)).toBe(false);

    const listing = bash(`tar -tzf "${prev}"`).stdout;
    expect(listing).toContain('./apps/web/dist/index.html');
    expect(listing).not.toContain('node_modules');
    expect(listing).not.toContain('dist.prev');
    expect(listing).not.toMatch(/\.env/);

    const described = bash(describeSnapshotScript(prev));
    expect(described.status).toBe(0);
    expect(described.stdout).toContain('aaaaaaaaaaaa');

    deployOver(app);
    const restored = bash(restoreScript(app, prev));
    expect(restored.status).toBe(0);
    expect(restored.stdout).toContain('restored aaaaaaaaaaaa');

    expect(read(app, 'apps/api/src/main.ts')).toBe('old api');
    expect(read(app, 'pnpm-lock.yaml')).toBe('old lock');
    expect(read(app, 'apps/web/dist/index.html')).toBe('old html');
    // The bundle is replaced wholesale, not merged.
    expect(existsSync(join(app, 'apps/web/dist/assets/index-NEW.js'))).toBe(false);
    expect(existsSync(join(app, 'apps/web/dist/assets/index-OLD.js'))).toBe(true);
    expect(existsSync(join(app, 'apps/web/dist.bad'))).toBe(false);
    // Server-owned files are left alone.
    expect(read(app, '.env')).toBe('DATABASE_URL=server-secret-rotated');
    expect(read(app, 'apps/web/.env')).toBe('VITE_X=server');
    expect(existsSync(join(app, 'node_modules/dep/index.js'))).toBe(true);
    // This tree has no release list (deployed before .release-files), so
    // nothing is removed: documented in RUNBOOK.
    expect(existsSync(join(app, 'apps/api/src/onlyInNew.ts'))).toBe(true);
  });

  test('a tree without a built bundle is not snapshotted, and the old snapshot survives', () => {
    const { app, prev } = liveTree();
    expect(bash(snapshotScript(app, prev)).status).toBe(0);
    const before = readFileSync(prev);
    rmSync(join(app, 'apps/web/dist'), { recursive: true });
    expect(bash(snapshotScript(app, prev)).status).not.toBe(0);
    expect(readFileSync(prev).equals(before)).toBe(true);
  });

  test('no snapshot: describe says so and restore changes nothing', () => {
    const { app, prev } = liveTree();
    const d = bash(describeSnapshotScript(prev));
    expect(d.status).toBe(3);
    expect(d.stderr).toContain('no previous release');
    expect(bash(restoreScript(app, prev)).status).not.toBe(0);
    expect(read(app, 'apps/web/dist/index.html')).toBe('old html');
  });

  test('a corrupt snapshot fails before the live bundle is touched', () => {
    const { app, prev } = liveTree();
    writeFileSync(prev, 'not a tarball');
    expect(bash(restoreScript(app, prev)).status).not.toBe(0);
    expect(read(app, 'apps/web/dist/index.html')).toBe('old html');
  });
});

// Review OPS-01 (2026-11-09): a deploy that failed after extracting left a
// tree that never ran, and the next deploy kept it as its rollback point.
describe("the web bundle swap keeps earlier releases' hashed files", () => {
  /** A tree with no bundle yet; `build(n)` is what `vite build` leaves in dist.next. */
  function webTree() {
    const home = mkdtempSync(join(tmpdir(), 'deploy-swap-'));
    dirs.push(home);
    const app = join(home, 'compass-alpha');
    mkdirSync(join(app, 'apps/web'), { recursive: true });
    const build = (n: number, extra: Record<string, string> = {}) => {
      rmSync(join(app, 'apps/web/dist.next'), { recursive: true, force: true });
      put(app, 'apps/web/dist.next/index.html', `html ${n}`);
      put(app, 'apps/web/dist.next/build-id.txt', `build-${n}`);
      put(app, `apps/web/dist.next/assets/index-R${n}.js`, `entry ${n}`);
      put(app, `apps/web/dist.next/assets/OrderPage-R${n}.js`, `order ${n}`);
      // A chunk whose content did not change keeps its name across builds.
      put(app, 'apps/web/dist.next/assets/vendor-SAME.js', 'vendor');
      for (const [rel, body] of Object.entries(extra)) put(app, `apps/web/dist.next/${rel}`, body);
    };
    const swap = () => bash(swapWebBundleScript(app));
    const assets = () => readdirSync(join(app, 'apps/web/dist/assets')).sort();
    return { app, build, swap, assets };
  }

  test('the first bundle on a server: swapped in, nothing to carry', () => {
    const { app, build, swap, assets } = webTree();
    build(1);
    expect(swap().status).toBe(0);
    expect(assets()).toEqual(['OrderPage-R1.js', 'index-R1.js', 'vendor-SAME.js']);
    expect(read(app, 'apps/web/dist/index.html')).toBe('html 1');
    expect(existsSync(join(app, 'apps/web/dist.next'))).toBe(false);
    expect(existsSync(join(app, 'apps/web/dist.prev'))).toBe(false);
  });

  test('a page opened on the previous release still finds its chunks', () => {
    const { app, build, swap, assets } = webTree();
    build(1);
    swap();
    build(2);
    expect(swap().status).toBe(0);
    expect(assets()).toEqual([
      'OrderPage-R1.js',
      'OrderPage-R2.js',
      'index-R1.js',
      'index-R2.js',
      'vendor-SAME.js',
    ]);
    expect(read(app, 'apps/web/dist/assets/OrderPage-R1.js')).toBe('order 1');
    // The page itself is the new one, and dist.prev is the old bundle whole.
    expect(read(app, 'apps/web/dist/index.html')).toBe('html 2');
    expect(read(app, 'apps/web/dist/build-id.txt')).toBe('build-2');
    expect(read(app, 'apps/web/dist.prev/index.html')).toBe('html 1');
    expect(read(app, 'apps/web/dist.prev/assets/index-R1.js')).toBe('entry 1');
  });

  test('two earlier releases are kept, the third is dropped', () => {
    const { build, swap, assets } = webTree();
    for (const n of [1, 2, 3, 4]) {
      build(n);
      expect(swap().status).toBe(0);
    }
    const names = assets();
    expect(names).toContain('index-R4.js');
    expect(names).toContain('OrderPage-R3.js');
    expect(names).toContain('OrderPage-R2.js');
    expect(names.filter((n) => n.includes('-R1.'))).toEqual([]);
    // A file every build made is there once, and stays.
    expect(names.filter((n) => n === 'vendor-SAME.js')).toHaveLength(1);
  });

  test('a live bundle from before the lists counts as one release', () => {
    const { app, build, swap, assets } = webTree();
    put(app, 'apps/web/dist/index.html', 'html 0');
    put(app, 'apps/web/dist/assets/index-R0.js', 'entry 0');
    build(1);
    expect(swap().status).toBe(0);
    expect(assets()).toContain('index-R0.js');
    build(2);
    swap();
    expect(assets()).toContain('index-R0.js');
    build(3);
    swap();
    expect(assets().filter((n) => n.includes('-R0.'))).toEqual([]);
  });

  test('a new file is never replaced by an old one of the same name', () => {
    const { app, build, swap } = webTree();
    build(1, { 'assets/logo.svg': 'old logo' });
    swap();
    build(2, { 'assets/logo.svg': 'new logo' });
    swap();
    expect(read(app, 'apps/web/dist/assets/logo.svg')).toBe('new logo');
    expect(read(app, 'apps/web/dist.prev/assets/logo.svg')).toBe('old logo');
  });

  test('a build that made no page: nothing is swapped, the live bundle stays', () => {
    const { app, build, swap } = webTree();
    build(1);
    swap();
    build(2);
    rmSync(join(app, 'apps/web/dist.next/index.html'));
    expect(swap().status).not.toBe(0);
    expect(read(app, 'apps/web/dist/index.html')).toBe('html 1');
  });

  test('snapshot and restore take the kept files with the bundle', () => {
    const { app, build, swap, assets } = webTree();
    const prev = join(dirname(app), 'compass-alpha.prev.tar.gz');
    build(1);
    swap();
    build(2);
    swap();
    const before = assets();
    expect(bash(snapshotScript(app, prev)).status).toBe(0);
    build(3);
    swap();
    expect(bash(restoreScript(app, prev)).status).toBe(0);
    expect(read(app, 'apps/web/dist/index.html')).toBe('html 2');
    expect(assets()).toEqual(before);
    // The next deploy after a rollback carries on from the restored lists.
    build(4);
    expect(swap().status).toBe(0);
    expect(assets()).toContain('OrderPage-R2.js');
    expect(assets()).toContain('OrderPage-R1.js');
  });
});

describe('a deploy that stopped after extracting', () => {
  test('is not kept as the rollback point: the snapshot from before it stays', () => {
    const { app, prev } = liveTree();
    expect(bash(snapshotScript(app, prev)).status).toBe(0);
    expect(bash(markIncompleteScript('bbbbbbbbbbbb', app)).status).toBe(0);
    expect(read(app, INCOMPLETE_MARKER)).toMatch(/^bbbbbbbbbbbb \d{4}-\d\d-\d\dT/);
    put(app, 'apps/api/src/main.ts', 'new api, never started');

    const snap = bash(snapshotScript(app, prev));
    expect(snap.status).toBe(0);
    expect(snap.stdout).toContain('the last deploy did not finish (bbbbbbbbbbbb');
    expect(bash(`tar -xzOf "${prev}" ./apps/api/src/main.ts`).stdout).toBe('old api');
  });

  test('with no earlier snapshot the deploy stops before extracting', () => {
    const { app, prev } = liveTree();
    bash(markIncompleteScript('bbbbbbbbbbbb', app));
    const snap = bash(snapshotScript(app, prev));
    expect(snap.status).toBe(4);
    expect(snap.stderr).toContain('no earlier snapshot');
    expect(existsSync(prev)).toBe(false);
  });

  test('putting the kept release back clears the mark', () => {
    const { app, prev } = liveTree();
    bash(snapshotScript(app, prev));
    bash(markIncompleteScript('bbbbbbbbbbbb', app));
    deployOver(app);
    expect(bash(restoreScript(app, prev)).status).toBe(0);
    expect(read(app, 'apps/api/src/main.ts')).toBe('old api');
    expect(existsSync(join(app, INCOMPLETE_MARKER))).toBe(false);
  });

  test('a finished deploy clears the mark and is kept next time', () => {
    const { app, prev } = liveTree();
    bash(markIncompleteScript('bbbbbbbbbbbb', app));
    expect(bash(clearIncompleteScript(app)).status).toBe(0);
    expect(existsSync(join(app, INCOMPLETE_MARKER))).toBe(false);
    expect(bash(snapshotScript(app, prev)).stdout).toContain('kept aaaaaaaaaaaa');
  });
});

// 2026-11-12: the deploy after a revert stopped at its install, and so did
// putting the previous release back: packages/streams, which only the
// reverted release had, was still on disk and failed the frozen install.
describe('workspace packages the release does not have', () => {
  const LOCK = [
    "lockfileVersion: '9.0'",
    '',
    'importers:',
    '',
    '  .:',
    '    devDependencies: {}',
    '',
    '  apps/api:',
    '    dependencies: {}',
    '',
    '  packages/db:',
    '    dependencies: {}',
    '',
    '  tests/e2e:',
    '    devDependencies: {}',
    '',
  ].join('\n');

  /** The live tree after extracting a release that lists apps/api, packages/db and tests/e2e. */
  function extractedOver() {
    const { app } = liveTree();
    put(app, 'pnpm-lock.yaml', LOCK);
    for (const dir of ['apps/api', 'packages/db', 'tests/e2e'])
      put(app, `${dir}/package.json`, '{}');
    put(app, 'packages/old/package.json', '{}');
    put(app, 'packages/old/src/index.ts', 'only the previous release had this');
    put(app, 'packages/old/node_modules/dep/index.js', 'dep');
    return app;
  }

  test("a package the release's lockfile does not list is removed, node_modules and all", () => {
    const app = extractedOver();
    const run = bash(staleWorkspacesScript(app));
    expect(run.status).toBe(0);
    expect(run.stdout).toBe('removed packages/old: not a workspace package of this release\n');
    expect(existsSync(join(app, 'packages/old'))).toBe(false);
    for (const dir of ['apps/api', 'packages/db', 'tests/e2e']) {
      expect(read(app, `${dir}/package.json`)).toBe('{}');
    }
    expect(read(app, 'apps/api/src/main.ts')).toBe('old api');
    expect(read(app, 'apps/web/dist/index.html')).toBe('old html');
    expect(read(app, 'node_modules/dep/index.js')).toBe('dep');
    expect(read(app, '.env')).toBe('DATABASE_URL=server-secret');
    // Nothing left to remove the second time.
    expect(bash(staleWorkspacesScript(app)).stdout).toBe('');
  });

  test('a folder without a package.json is not a package and stays', () => {
    const app = extractedOver();
    // What a checkout keeps of a removed package: its ignored node_modules.
    put(app, 'packages/gone/node_modules/dep/index.js', 'dep');
    bash(staleWorkspacesScript(app));
    expect(read(app, 'packages/gone/node_modules/dep/index.js')).toBe('dep');
  });

  test('without a lockfile that lists importers nothing is removed', () => {
    const app = extractedOver();
    put(app, 'pnpm-lock.yaml', 'not a lockfile');
    expect(bash(staleWorkspacesScript(app)).status).toBe(0);
    rmSync(join(app, 'pnpm-lock.yaml'));
    expect(bash(staleWorkspacesScript(app)).status).toBe(0);
    expect(read(app, 'packages/old/package.json')).toBe('{}');
    expect(read(app, 'apps/api/package.json')).toBe('{}');
  });

  test("none of this repository's own packages is removed", () => {
    const home = mkdtempSync(join(tmpdir(), 'deploy-remote-'));
    dirs.push(home);
    const files = spawnSync(
      'git',
      ['ls-files', ...WORKSPACE_GLOBS.map((glob) => `:(glob)${glob}/package.json`)],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .stdout.split('\n')
      .filter(Boolean);
    expect(files).toContain('apps/api/package.json');
    put(home, 'pnpm-lock.yaml', readFileSync(join(ROOT, 'pnpm-lock.yaml'), 'utf8'));
    for (const file of files) put(home, file, '{}');
    const run = bash(staleWorkspacesScript(home));
    expect(run).toMatchObject({ status: 0, stdout: '' });
    for (const file of files) expect(existsSync(join(home, file))).toBe(true);
  });

  test("its globs are pnpm-workspace.yaml's", () => {
    const yaml = readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8');
    const block = yaml.split('packages:\n')[1]!.split(/\n(?!\s+-)/)[0]!;
    const globs = [...block.matchAll(/-\s+"([^"]+)"/g)].map((m) => m[1]);
    expect(globs).toEqual([...WORKSPACE_GLOBS]);
  });
});

// Review OPS-02 (2026-11-09): backups failed silently from 2026-08 to 11.
describe('backup health before a deploy', () => {
  const healthy = 'timer=active\nunit=inactive\nlatest=/b/compass-2026-11-09-033000.dump\nage=3600';

  test('a running timer, a clean last run and a recent dump pass', () => {
    expect(backupProblem(healthy)).toBeNull();
  });

  test('each way of failing is named', () => {
    expect(backupProblem(healthy.replace('timer=active', 'timer=inactive'))).toContain(
      'timer is not running (compass-backup.timer: inactive)',
    );
    expect(backupProblem(healthy.replace('timer=active', 'timer='))).toContain('not installed');
    expect(backupProblem(healthy.replace('unit=inactive', 'unit=failed'))).toContain(
      'last backup run failed',
    );
    expect(backupProblem('timer=active\nunit=inactive\nlatest=\nage=-1')).toBe(
      'there is no backup file',
    );
    expect(backupProblem(healthy.replace('age=3600', `age=${BACKUP_MAX_AGE_SECONDS + 7200}`))).toBe(
      'the newest backup is 28 hours old (/b/compass-2026-11-09-033000.dump)',
    );
  });

  test('the script finds the newest dump and its age', () => {
    const dir = mkdtempSync(join(tmpdir(), 'backups-'));
    dirs.push(dir);
    put(dir, 'compass-2026-11-07-033000.dump', 'old');
    put(dir, 'compass-2026-11-08-033000.dump', 'new');
    bash(`touch -d '50 hours ago' "${dir}/compass-2026-11-07-033000.dump"`);
    bash(`touch -d '2 hours ago' "${dir}/compass-2026-11-08-033000.dump"`);
    const out = bash(backupHealthScript(dir)).stdout;
    expect(out).toContain(`latest=${dir}/compass-2026-11-08-033000.dump`);
    const age = Number(/^age=(-?\d+)$/m.exec(out)?.[1]);
    expect(age).toBeGreaterThanOrEqual(7200);
    expect(age).toBeLessThan(7300);
  });

  test('an empty folder reports no dump', () => {
    const dir = mkdtempSync(join(tmpdir(), 'backups-'));
    dirs.push(dir);
    const out = bash(backupHealthScript(dir)).stdout;
    expect(out).toContain('latest=\n');
    expect(out).toContain('age=-1');
  });
});

describe('migrations pending before a deploy (OPS-10)', () => {
  test("reads migrate.ts --pending's lines, and nothing else", () => {
    const output = [
      '$ bun run src/migrate.ts --pending',
      'pending: 0067_attendance_face_ring',
      'pending: 0068_attendance_keep_records',
      '[migrate] pending: 0070_not_ours',
      '',
    ].join('\n');
    expect(pendingMigrationTags(output)).toEqual([
      '0067_attendance_face_ring',
      '0068_attendance_keep_records',
    ]);
    expect(pendingMigrationTags('$ bun run src/migrate.ts --pending\n')).toEqual([]);
  });
});

describe('the production switches in the server .env (OPS-22)', () => {
  function serverEnv(body: string | null) {
    const app = mkdtempSync(join(tmpdir(), 'deploy-prod-env-'));
    dirs.push(app);
    if (body !== null) put(app, '.env', body);
    return app;
  }
  const check = (body: string | null) => {
    const r = bash(productionEnvScript(serverEnv(body)));
    expect(r.status).toBe(0);
    return productionEnvProblems(r.stdout);
  };

  test('production, or left to the units, passes', () => {
    expect(check('NODE_ENV=production\nDATABASE_URL=x\n')).toEqual([]);
    expect(check('NODE_ENV="production"\nCOMPASS_RELEASE_CHANNEL=production\n')).toEqual([]);
    expect(check('DATABASE_URL=x\n# NODE_ENV=development\n')).toEqual([]);
    expect(check(null)).toEqual([]);
  });

  test('an .env copied from .env.example is refused, naming both switches', () => {
    expect(check('NODE_ENV=development\nCOMPASS_RELEASE_CHANNEL=development\nPORT=3000\n')).toEqual(
      [
        'the server .env sets NODE_ENV=development; it must be production or left out',
        'the server .env sets COMPASS_RELEASE_CHANNEL=development; it must be production or left out',
      ],
    );
    expect(check('COMPASS_RELEASE_CHANNEL=staging\n')).toHaveLength(1);
    expect(check('NODE_ENV=\n')).toEqual([
      'the server .env sets NODE_ENV=(empty); it must be production or left out',
    ]);
  });

  test('the last line wins, as in systemd', () => {
    expect(check('NODE_ENV=development\nNODE_ENV=production\n')).toEqual([]);
    expect(check('NODE_ENV=production\nNODE_ENV=development\n')).toHaveLength(1);
  });

  test('only the two switches are read', () => {
    const r = bash(productionEnvScript(serverEnv('JWT_SECRET=hunter2\nNODE_ENV=production\n')));
    expect(r.stdout).not.toContain('hunter2');
  });

  test('output that is not a verdict is not a pass', () => {
    expect(() => productionEnvProblems('')).toThrow('unexpected output');
    expect(() => productionEnvProblems('NODE_ENV=production\n')).toThrow('unexpected output');
    expect(() => productionEnvProblems('JWT_SECRET=x\nenv-read\n')).toThrow('unexpected output');
  });
});

describe('the dev login bypass in a server .env (OPS-03)', () => {
  /** A live tree with these files and no package .env (as on the server). */
  function envTree(files: Record<string, string>) {
    const app = mkdtempSync(join(tmpdir(), 'deploy-env-'));
    dirs.push(app);
    for (const [rel, body] of Object.entries(files)) put(app, rel, body);
    return app;
  }
  const check = (app: string) => bash(devBypassScript(app));

  test('a bypass in the root .env is found, though no package has an .env', () => {
    const app = envTree({
      '.env': 'DATABASE_URL=x\nVITE_DEV_MOCK_INIT_DATA=user=1\n',
      'apps/web/.env': 'VITE_X=1\n',
    });
    const r = check(app);
    expect(r.status).toBe(0);
    expect(devBypassFiles(r.stdout)).toEqual([join(app, '.env')]);
  });

  test("an app's .env is searched too", () => {
    const app = envTree({
      '.env': 'DATABASE_URL=x\n',
      'apps/web/.env': 'VITE_DEV_MOCK_INIT_DATA=user=1\n',
    });
    expect(devBypassFiles(check(app).stdout)).toEqual([join(app, 'apps/web/.env')]);
  });

  test('empty or commented out is clean, and so is a tree with no .env at all', () => {
    const app = envTree({ '.env': 'VITE_DEV_MOCK_INIT_DATA=\n# VITE_DEV_MOCK_INIT_DATA=user=1\n' });
    expect(devBypassFiles(check(app).stdout)).toEqual([]);
    expect(devBypassFiles(check(envTree({})).stdout)).toEqual([]);
  });

  // root reads any file, so the unreadable one would not be.
  test.skipIf(process.getuid?.() === 0)('an .env grep cannot read fails the check', () => {
    const app = envTree({
      '.env': 'VITE_DEV_MOCK_INIT_DATA=user=1\n',
      'apps/web/.env': 'VITE_X=1\n',
    });
    chmodSync(join(app, 'apps/web/.env'), 0o000);
    const r = check(app);
    expect(r.status).toBe(2);
    expect(() => devBypassFiles(r.stdout)).toThrow('unexpected output');
  });

  test('output that is not a verdict is not a pass', () => {
    expect(() => devBypassFiles('')).toThrow();
    expect(() => devBypassFiles('bypass\n')).toThrow();
    expect(() => devBypassFiles('/app/.env\nclean\n')).toThrow();
  });
});

describe('the database role (OPS-04)', () => {
  test('a role subject to row-level security passes', () => {
    expect(rlsRoleProblem('false,false\n')).toBeNull();
  });

  test('BYPASSRLS, a superuser, or any other answer stops the deploy', () => {
    expect(rlsRoleProblem('true,false')).toContain('BYPASSRLS');
    expect(rlsRoleProblem('true,true')).toContain('BYPASSRLS');
    expect(rlsRoleProblem('false,true')).toContain('superuser');
    expect(rlsRoleProblem('')).toContain('unexpected');
    expect(rlsRoleProblem('f,f')).toContain('unexpected');
  });
});

describe('the server toolchain (OPS-21)', () => {
  const pinned = { bun: '1.4.4', pnpm: '12.16.1', node: '>=26' };
  const said = (bun: string, pnpm: string, node: string) =>
    `bun=${bun}\npnpm=${pnpm}\nnode=${node}\n`;

  test('the script answers one line per tool, also for a tool that is not there', () => {
    const r = bash(toolchainScript());
    expect(r.status).toBe(0);
    const keys = r.stdout
      .trim()
      .split('\n')
      .map((l) => l.split('=')[0]);
    expect(keys).toEqual(['bun', 'pnpm', 'node']);
  });

  test("the repository's own pins can be read", () => {
    const own = pinnedToolchain(
      readFileSync(join(ROOT, '.bun-version'), 'utf8'),
      readFileSync(join(ROOT, 'package.json'), 'utf8'),
    );
    expect(own.bun).toMatch(/^\d+\.\d+\.\d+$/);
    expect(own.pnpm).toMatch(/^\d+\.\d+\.\d+$/);
    expect(meetsVersionRange('v999.0.0', own.node)).toBe(true);
  });

  test('pins: packageManager may carry a hash; a missing or odd pin is an error', () => {
    const pkg = (o: object) => JSON.stringify(o);
    expect(
      pinnedToolchain(
        '1.4.4\r\n',
        pkg({ packageManager: 'pnpm@12.16.1+sha512.abc', engines: { node: '>=26' } }),
      ),
    ).toEqual(pinned);
    expect(() =>
      pinnedToolchain('latest', pkg({ packageManager: 'pnpm@12.16.1', engines: { node: '>=26' } })),
    ).toThrow('.bun-version');
    expect(() =>
      pinnedToolchain('1.4.4', pkg({ packageManager: 'yarn@4.0.0', engines: { node: '>=26' } })),
    ).toThrow('packageManager');
    expect(() => pinnedToolchain('1.4.4', pkg({ packageManager: 'pnpm@12.16.1' }))).toThrow(
      'engines.node',
    );
  });

  test('version ranges: >=N[.M[.P]] or an exact version', () => {
    expect(meetsVersionRange('v26.13.0', '>=26')).toBe(true);
    expect(meetsVersionRange('v25.9.1', '>=26')).toBe(false);
    expect(meetsVersionRange('26.13.0', '>= 26.14')).toBe(false);
    expect(meetsVersionRange('v26.13.0', '26.13.0')).toBe(true);
    expect(meetsVersionRange('v26.13.1', '26.13.0')).toBe(false);
    expect(meetsVersionRange('missing', '>=26')).toBe(false);
    expect(meetsVersionRange('v26.13.0', '^26')).toBeNull();
    expect(meetsVersionRange('v26.13.0', '26')).toBeNull();
  });

  test('a server on the pins passes', () => {
    expect(toolchainProblems(said('1.4.4', '12.16.1', 'v26.13.0'), pinned)).toEqual([]);
  });

  test('each tool off its pin, or silent, is named', () => {
    const out = toolchainProblems(said('1.3.13', 'missing', 'v24.1.0'), pinned);
    expect(out).toHaveLength(3);
    expect(out[0]).toContain('1.3.13');
    expect(out[0]).toContain('.bun-version pins 1.4.4');
    expect(out[1]).toContain('pnpm is missing');
    expect(out[2]).toContain('v24.1.0');
    expect(toolchainProblems('', pinned)).toHaveLength(3);
    expect(toolchainProblems('', pinned)[0]).toContain('no answer');
  });

  test('an engines.node this check cannot read is a problem, not a pass', () => {
    const out = toolchainProblems(said('1.4.4', '12.16.1', 'v26.13.0'), { ...pinned, node: '^26' });
    expect(out).toEqual([expect.stringContaining('cannot be checked')]);
  });
});

describe('host key verification', () => {
  const hasSsh = installed('ssh', "the check of the deploy's ssh options");
  const hasKeygen = installed('ssh-keygen', 'the lookups in the pinned known_hosts');

  test('ssh options require a pinned key and never add one', () => {
    const o = sshOptions('/k/key.pem', '/repo/infra/deploy/known_hosts');
    expect(o).toContain('StrictHostKeyChecking=yes');
    expect(o).toContain('UserKnownHostsFile="/repo/infra/deploy/known_hosts"');
    expect(o).not.toContain('StrictHostKeyChecking=no');
  });

  test.skipIf(!hasSsh)('ssh resolves those options as written (ssh -G, no connection)', () => {
    const kh = knownHostsFile(ROOT, {});
    // TEST-NET-3: ssh -G resolves options without connecting anywhere.
    const g = bash(`ssh -G ${sshOptions('/dev/null', kh)} ubuntu@203.0.113.10`);
    expect(g.status).toBe(0);
    expect(g.stdout).toMatch(/^stricthostkeychecking (yes|true)$/m);
    expect(g.stdout).toContain(`userknownhostsfile ${kh}`);
    // OPS-07: a dead link ends the session instead of hanging the deploy.
    expect(g.stdout).toMatch(/^connecttimeout 20$/m);
    expect(g.stdout).toMatch(/^serveraliveinterval 15$/m);
    expect(g.stdout).toMatch(/^serveralivecountmax 8$/m);
  });

  test('the production host is pinned in the repo file; env overrides the file', () => {
    const kh = knownHostsFile(ROOT, {});
    expect(kh).toBe(join(ROOT, 'infra', 'deploy', 'known_hosts'));
    expect(knownHostsFile(ROOT, { COMPASS_DEPLOY_KNOWN_HOSTS: '/x/kh' })).toBe('/x/kh');
    expect(hostName('ubuntu@203.0.113.10')).toBe('203.0.113.10');
    expect(hostName('203.0.113.10')).toBe('203.0.113.10');
    // One host, three key types, its name hashed: the repo is public and
    // does not name the server (2026-11-10).
    const lines = readFileSync(kh, 'utf8').trim().split('\n');
    expect(lines.map((l) => l.split(' ')[1]).sort()).toEqual([
      'ecdsa-sha2-nistp256',
      'ssh-ed25519',
      'ssh-rsa',
    ]);
    for (const line of lines) expect(line).toMatch(/^\|1\|[A-Za-z0-9+/=]+\|[A-Za-z0-9+/=]+ /);
  });

  test.skipIf(!hasKeygen)('a host that is not the server finds no key in the file', () => {
    const kh = knownHostsFile(ROOT, {});
    // TEST-NET-3 again: a lookup in the hashed file tells hosts apart.
    expect(bash(`ssh-keygen -F 203.0.113.10 -f "${kh}"`).status).not.toBe(0);
  });

  // The server's address is in the deploy's own env, never in the repo.
  const target = process.env.COMPASS_DEPLOY_HOST;
  test.skipIf(!hasKeygen || !target)('with COMPASS_DEPLOY_HOST set, all three keys are its', () => {
    const kh = knownHostsFile(ROOT, {});
    const found = bash(`ssh-keygen -F ${hostName(target!)} -f "${kh}"`);
    expect(found.stdout.split('\n').filter((l) => l.startsWith('|1|'))).toHaveLength(3);
  });
});

describe('a step on the server (OPS-07)', () => {
  const runs = 'the runs of a step on the server';
  const hasTools = installed('timeout', runs) && installed('flock', runs);
  /** A lock file in a scratch directory, for one test. */
  function scratchLock() {
    const dir = mkdtempSync(join(tmpdir(), 'remote-step-'));
    dirs.push(dir);
    return join(dir, 'deploy.lock');
  }
  /** Whether `pid` is still running (a zombie has ended). */
  function running(pid: number) {
    const stat = bash(`ps -o stat= -p ${pid}`).stdout.trim();
    return stat !== '' && !stat.startsWith('Z');
  }

  test('a failed step says how it ended, not its command line', () => {
    const failed = (status: number | null, stderr: string) =>
      Object.assign(new Error(`Command failed: ssh -i key host "echo ZWNobw== | …"\n${stderr}`), {
        status,
        stderr,
      });
    const said = (err: unknown) => (remoteStepError(err, 1110) as Error).message;
    expect(said(failed(124, ''))).toBe('the server stopped this step after 18.5 min');
    expect(said(failed(255, 'ssh: connect to host x port 22: Connection timed out\n'))).toBe(
      'ssh failed (exit 255): ssh: connect to host x port 22: Connection timed out',
    );
    expect(said(failed(2, 'psql: error: one\npsql: error: FATAL\n'))).toBe(
      'exit 2 on the server: psql: error: FATAL',
    );
    expect(said(failed(1, ''))).toBe('exit 1 on the server');
    // Killed here at its limit: the message runCapture gave it stays.
    const local = new Error('ssh did not finish within 20 min');
    expect(remoteStepError(local, 1110)).toBe(local);
  });

  test('the server ends a step a minute and a half before the deploy gives up', () => {
    expect(serverLimitSecs(20 * 60_000)).toBe(1110);
    expect(serverLimitSecs(60_000)).toBe(1);
  });

  test.skipIf(!hasTools)('runs the script as written, exit code and all', () => {
    const r = bash(remoteCommand(`echo "it's $((6 * 7))"; exit 3`, 60, scratchLock()));
    expect([r.status, r.stdout]).toEqual([3, "it's 42\n"]);
  });

  test.skipIf(!hasTools)('ends at its limit, with what it started', async () => {
    const lock = scratchLock();
    const pidFile = join(dirname(lock), 'child.pid');
    const started = Date.now();
    const r = bash(remoteCommand(`sleep 30 & echo $! > "${pidFile}"; sleep 30`, 1, lock));
    expect(r.status).toBe(124);
    expect(Date.now() - started).toBeLessThan(10_000);
    const child = Number(readFileSync(pidFile, 'utf8'));
    for (let i = 0; i < 20 && running(child); i++) await Bun.sleep(100);
    expect(running(child)).toBe(false);
  });

  test.skipIf(!hasTools)('waits for a step that still runs, within its limit', async () => {
    const lock = scratchLock();
    const held = join(dirname(lock), 'held');
    // A step from a lost connection, still holding the lock for 3 s.
    const earlier = spawn('flock', [lock, 'sh', '-c', `touch "${held}"; sleep 3`]);
    const done = new Promise((resolve) => earlier.on('exit', resolve));
    while (!existsSync(held)) await Bun.sleep(20);
    // Waiting counts toward the limit.
    expect(bash(remoteCommand('echo next', 1, lock)).status).toBe(124);
    const started = Date.now();
    const r = bash(remoteCommand('echo next', 60, lock));
    expect(r.stdout).toBe('next\n');
    expect(Date.now() - started).toBeGreaterThan(1000);
    await done;
  });
});

describe('incremental upload', () => {
  /**
   * The seed script on a scratch stage with no earlier tarball, run with
   * an rsync on PATH or none. It only looks for rsync, so a stand-in will
   * do: these run whether or not this machine has rsync (review TEST4-19).
   */
  function seed(withRsync: boolean) {
    const base = mkdtempSync(join(tmpdir(), 'ship-'));
    dirs.push(base);
    const bin = join(base, 'bin');
    mkdirSync(bin);
    if (withRsync) {
      put(bin, 'rsync', '#!/bin/sh\n');
      chmodSync(join(bin, 'rsync'), 0o755);
    }
    const path = withRsync ? `${bin}:${process.env.PATH}` : bin;
    const stage = join(base, 'src');
    const r = bash(`PATH="${path}"\n${stageSeedScript(stage, join(base, 'missing.tar.gz'))}`);
    return { r, stage };
  }

  test('no earlier tarball: an empty stage, and rsync sends everything', () => {
    const { r, stage } = seed(true);
    expect([r.status, r.stdout.trim()]).toEqual([0, 'empty']);
    expect(existsSync(join(stage, 'CompassAlpha'))).toBe(true);
  });

  test('no rsync on the server: the seed script fails', () => {
    const { r, stage } = seed(false);
    expect(r.status).not.toBe(0);
    expect(existsSync(stage)).toBe(false);
  });
});

/** A release tarball as steps 1 and 2 make it: every path under RELEASE_TOP/. */
function releaseTarball(home: string, name: string, files: Record<string, string>): string {
  const src = mkdtempSync(join(home, 'release-'));
  for (const [rel, body] of Object.entries(files)) put(join(src, RELEASE_TOP), rel, body);
  const tarball = join(home, `${name}.tar.gz`);
  const r = bash(`tar -czf "${tarball}" -C "${src}" ${RELEASE_TOP}`);
  if (r.status !== 0) throw new Error(r.stderr);
  return tarball;
}

function listed(app: string): string[] {
  return read(app, RELEASE_FILES).trim().split('\n');
}

// Review OPS-01 (2026-11-12): extracting over the live tree never deleted a
// file, so whatever a release dropped stayed on disk. A dropped package then
// failed the frozen install, after a revert and again when the release
// before it was put back.
describe('files a release no longer ships', () => {
  const v1 = {
    'apps/api/src/main.ts': 'api v1',
    'apps/api/src/gone.ts': 'dropped in v2',
    'packages/old/src/index.ts': 'a package dropped in v2',
    'docs/notes.md': 'notes',
  };
  const v2 = {
    'apps/api/src/main.ts': 'api v2',
    'apps/api/src/added.ts': 'new in v2',
    'docs/notes.md': 'notes',
  };

  test('the first extract removes nothing and keeps the list', () => {
    const { home, app } = liveTree();
    const r = bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(read(app, 'apps/api/src/main.ts')).toBe('api v1');
    expect(listed(app)).toEqual(Object.keys(v1).sort());
    // What the live tree had besides stays.
    expect(read(app, 'apps/web/dist/index.html')).toBe('old html');
    expect(read(app, '.env')).toBe('DATABASE_URL=server-secret');
    expect(existsSync(join(app, 'node_modules/dep/index.js'))).toBe(true);
    expect(existsSync(join(app, `${RELEASE_FILES}.next`))).toBe(false);
  });

  test('the next extract removes what that release dropped, and the folders it emptied', () => {
    const { home, app } = liveTree();
    bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    put(app, 'apps/api/uploads/photo.jpg', 'made on the server');
    const r = bash(extractScript(app, releaseTarball(home, 'v2', v2)));
    expect(r.status).toBe(0);
    expect(r.stdout.trim().split('\n').sort()).toEqual([
      'removed apps/api/src/gone.ts: not in this release',
      'removed packages/old/src/index.ts: not in this release',
    ]);
    expect(existsSync(join(app, 'apps/api/src/gone.ts'))).toBe(false);
    expect(existsSync(join(app, 'packages/old'))).toBe(false);
    expect(read(app, 'apps/api/src/main.ts')).toBe('api v2');
    expect(read(app, 'apps/api/src/added.ts')).toBe('new in v2');
    expect(listed(app)).toEqual(Object.keys(v2).sort());
    // The server's own files are never on a list.
    expect(read(app, 'apps/api/uploads/photo.jpg')).toBe('made on the server');
    expect(read(app, '.env')).toBe('DATABASE_URL=server-secret');
    expect(existsSync(join(app, 'node_modules/dep/index.js'))).toBe(true);
    expect(existsSync(join(app, `${RELEASE_FILES}.gone`))).toBe(false);
  });

  // #439 (2026-11-14): routers/run.ts, deleted in #432 before there was a
  // list, stayed on the server and shadowed routers/run/ until a release
  // removed an export it still imported.
  test('code a release before the list left behind goes, whatever the list says', () => {
    const { home, app } = liveTree();
    put(app, 'apps/api/src/trpc/routers/run.ts', 'deleted before the list');
    put(app, 'packages/shared/src/old.tsx', 'deleted before the list');
    put(app, 'scripts/old.mjs', 'deleted before the list');
    put(app, 'apps/api/uploads/notes.txt', 'made on the server');
    put(app, 'apps/web/node_modules/dep/index.js', 'installed');
    put(app, 'packages/shared/dist/index.js', 'built');
    put(app, 'apps/web/dist.next/assets/app.js', 'built');
    put(app, 'apps/web/.vite/deps/react.js', 'cache');
    put(app, 'docs/old.ts', 'not a code folder');
    const r = bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    expect(r.status).toBe(0);
    expect(r.stdout.trim().split('\n').sort()).toEqual([
      'removed apps/api/src/trpc/routers/run.ts: left from an older release',
      'removed packages/shared/src/old.tsx: left from an older release',
      'removed scripts/old.mjs: left from an older release',
    ]);
    expect(existsSync(join(app, 'apps/api/src/trpc'))).toBe(false);
    expect(existsSync(join(app, 'scripts'))).toBe(false);
    expect(read(app, 'apps/api/src/main.ts')).toBe('api v1');
    for (const kept of [
      'apps/api/uploads/notes.txt',
      'apps/web/node_modules/dep/index.js',
      'packages/shared/dist/index.js',
      'apps/web/dist.next/assets/app.js',
      'apps/web/.vite/deps/react.js',
      'apps/web/dist/assets/index-OLD.js',
      'node_modules/dep/index.js',
      'docs/old.ts',
    ]) {
      expect(existsSync(join(app, kept))).toBe(true);
    }
    expect(existsSync(join(app, `${RELEASE_FILES}.stale`))).toBe(false);
    // Nothing left over: the next extract of the same release removes nothing.
    expect(bash(extractScript(app, releaseTarball(home, 'v1b', v1))).stdout).toBe('');
  });

  test('a folder the server put files in stays', () => {
    const { home, app } = liveTree();
    bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    put(app, 'packages/old/node_modules/dep/index.js', 'installed');
    expect(bash(extractScript(app, releaseTarball(home, 'v2', v2))).status).toBe(0);
    expect(existsSync(join(app, 'packages/old/src'))).toBe(false);
    expect(read(app, 'packages/old/node_modules/dep/index.js')).toBe('installed');
  });

  test('a tarball that lists no release file extracts nothing', () => {
    const { home, app } = liveTree();
    bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    const before = read(app, RELEASE_FILES);
    // Not under RELEASE_TOP/: --strip-components would put it in the wrong place.
    put(home, 'odd/apps/api/src/main.ts', 'odd');
    const odd = join(home, 'odd.tar.gz');
    bash(`tar -czf "${odd}" -C "${home}" odd`);
    expect(bash(extractScript(app, odd)).status).not.toBe(0);
    expect(read(app, 'apps/api/src/main.ts')).toBe('api v1');
    expect(read(app, RELEASE_FILES)).toBe(before);
    expect(bash(extractScript(app, join(home, 'missing.tar.gz'))).status).not.toBe(0);
    expect(read(app, RELEASE_FILES)).toBe(before);
  });

  test('a path on the list that leads out of the app folder is never removed', () => {
    const { home, app } = liveTree();
    put(home, 'outside.txt', 'not the app');
    writeFileSync(
      join(app, RELEASE_FILES),
      ['../outside.txt', join(home, 'outside.txt'), 'apps/../../outside.txt', ''].join('\n'),
    );
    expect(bash(extractScript(app, releaseTarball(home, 'v1', v1))).status).toBe(0);
    expect(read(home, 'outside.txt')).toBe('not the app');
  });

  test('putting a release back removes what only the release put aside shipped', () => {
    const { home, app, prev } = liveTree();
    bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    expect(bash(snapshotScript(app, prev)).status).toBe(0);
    bash(extractScript(app, releaseTarball(home, 'v2', v2)));
    const r = bash(restoreScript(app, prev));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('removed apps/api/src/added.ts: only the release put aside had it');
    expect(existsSync(join(app, 'apps/api/src/added.ts'))).toBe(false);
    // What v2 had dropped comes back with the snapshot.
    expect(read(app, 'apps/api/src/gone.ts')).toBe('dropped in v2');
    expect(read(app, 'apps/api/src/main.ts')).toBe('api v1');
    expect(listed(app)).toEqual(Object.keys(v1).sort());
    for (const copy of ['undo', 'kept', 'kept.tar', 'gone']) {
      expect(existsSync(join(app, `${RELEASE_FILES}.${copy}`))).toBe(false);
    }
  });

  test('a snapshot from before the list: the newer files go, and no list is left', () => {
    const { home, app, prev } = liveTree();
    expect(bash(snapshotScript(app, prev)).status).toBe(0);
    bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    expect(bash(restoreScript(app, prev)).status).toBe(0);
    expect(existsSync(join(app, 'apps/api/src/gone.ts'))).toBe(false);
    expect(existsSync(join(app, 'packages/old'))).toBe(false);
    expect(existsSync(join(app, 'docs/notes.md'))).toBe(false);
    expect(read(app, 'apps/api/src/main.ts')).toBe('old api');
    expect(existsSync(join(app, RELEASE_FILES))).toBe(false);
  });

  test('the snapshot keeps the list, not its working copies', () => {
    const { home, app, prev } = liveTree();
    bash(extractScript(app, releaseTarball(home, 'v1', v1)));
    put(app, `${RELEASE_FILES}.undo`, 'left over');
    expect(bash(snapshotScript(app, prev)).status).toBe(0);
    const listing = bash(`tar -tzf "${prev}"`).stdout.split('\n');
    expect(listing).toContain(`./${RELEASE_FILES}`);
    expect(listing).not.toContain(`./${RELEASE_FILES}.undo`);
  });
});

/** bash, without blocking this process: the api the script asks runs in it. */
function bashAsync(script: string): Promise<{ status: number | null; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn('bash', ['-c', script]);
    let stdout = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.on('close', (status) => resolve({ status, stdout }));
  });
}

// 2026-11-12: the deploy could not tell an api that did not start from a
// broken way to it, so it put nothing back (review OPS-01).
describe('the units of the tree on disk', () => {
  const ALWAYS = [
    'compass-api.service',
    'compass-worker.service',
    'compass-app-tunnel.service',
    'compass-origin-watch.service',
    'compass-origin-watch.timer',
  ];

  /**
   * A server: the release in `app`, systemd's directory, and a `sudo` and
   * a `systemctl` that only write down what they were asked.
   */
  function server(units: readonly string[]) {
    const home = mkdtempSync(join(tmpdir(), 'deploy-units-'));
    dirs.push(home);
    const app = join(home, 'compass-alpha');
    for (const unit of units) put(app, `infra/systemd/${unit}`, `unit ${unit}`);
    put(app, 'infra/tunnel/compass-origin-watch.sh', '#!/bin/sh');
    for (const dir of ['etc', 'bin', 'stubs']) mkdirSync(join(home, dir));
    put(home, 'stubs/sudo', '#!/bin/sh\nexec "$@"\n');
    put(home, 'stubs/systemctl', `#!/bin/sh\necho "$*" >> "${home}/systemctl.log"\n`);
    bash(`chmod +x "${home}/stubs/sudo" "${home}/stubs/systemctl"`);
    const run = () =>
      bash(`PATH="${home}/stubs:$PATH"; ${unitsScript(app, join(home, 'etc'), join(home, 'bin'))}`);
    return { home, app, run };
  }
  const calls = (home: string) => read(home, 'systemctl.log').trim().split('\n');

  test('a release with every unit: all are copied, then reloaded and enabled', () => {
    const { home, run } = server([...ALWAYS, ...OPTIONAL_UNITS]);
    expect(run().status).toBe(0);
    for (const unit of [...ALWAYS, ...OPTIONAL_UNITS]) {
      expect(read(home, `etc/${unit}`)).toBe(`unit ${unit}`);
    }
    expect(existsSync(join(home, 'bin/compass-origin-watch'))).toBe(true);
    expect(calls(home)).toEqual([
      'daemon-reload',
      'enable compass-api.service compass-worker.service',
      'enable --now compass-app-tunnel.service compass-origin-watch.timer',
    ]);
  });

  test('a release from before the alert unit (a rollback): the script still reaches the end', () => {
    // The unit a newer release installed is still in systemd's directory.
    const { home, run } = server(ALWAYS);
    for (const unit of OPTIONAL_UNITS) put(home, `etc/${unit}`, 'left by the newer release');
    const result = run();
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    for (const unit of ALWAYS) expect(read(home, `etc/${unit}`)).toBe(`unit ${unit}`);
    // Its script is not on the disk any more, so the unit goes too.
    for (const unit of OPTIONAL_UNITS) expect(existsSync(join(home, `etc/${unit}`))).toBe(false);
    expect(calls(home)).toEqual([
      'daemon-reload',
      'enable compass-api.service compass-worker.service',
      'enable --now compass-app-tunnel.service compass-origin-watch.timer',
    ]);
  });

  test('that older release on a server that never had the alert unit', () => {
    const { home, run } = server(ALWAYS);
    expect(run().status).toBe(0);
    expect(calls(home)).toHaveLength(3);
  });

  test('a unit every release ships is still required', () => {
    const { home, run } = server(ALWAYS.filter((unit) => unit !== 'compass-worker.service'));
    expect(run().status).not.toBe(0);
    expect(existsSync(join(home, 'systemctl.log'))).toBe(false);
  });

  test('deploy.ts has one script for the units, the one tested here', () => {
    const deploy = readFileSync(join(ROOT, 'scripts/deploy.ts'), 'utf8');
    expect(deploy).not.toMatch(/function unitsScript/);
    expect(deploy).not.toMatch(/sudo cp [^\n]*infra\/systemd/);
    // After the extract, after a failed step is undone, after a release is put back.
    expect(deploy.match(/ssh\(unitsScript\(\)\)/g)?.length).toBe(3);
  });
});

describe('asking the api on the server itself', () => {
  function api(status: number) {
    return Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch: (req) =>
        new URL(req.url).pathname === '/health/ready'
          ? new Response('ready?', { status })
          : new Response('no', { status: 404 }),
    });
  }

  test('the status /health/ready answers each try, at the PORT the server .env sets last', async () => {
    const { app } = liveTree();
    const server = api(200);
    try {
      put(app, '.env', `DATABASE_URL=x\nPORT=1\nPORT="${server.port}"\nHOST=0.0.0.0\n`);
      const r = await bashAsync(localReadyScript(app, 2, 0));
      expect([r.status, r.stdout]).toEqual([0, '200\n200\n']);
      expect(localReadyVerdict(r.stdout, 2)).toBe('up');
    } finally {
      server.stop(true);
    }
  });

  test('an api that is not ready answers its status', async () => {
    const { app } = liveTree();
    const server = api(503);
    try {
      put(app, '.env', `PORT=${server.port}\nHOST='127.0.0.1'\n`);
      const r = await bashAsync(localReadyScript(app, 2, 0));
      expect(r.stdout).toBe('503\n503\n');
      expect(localReadyVerdict(r.stdout, 2)).toBe('down');
    } finally {
      server.stop(true);
    }
  });

  test('nothing listening answers 000', async () => {
    const { app } = liveTree();
    const server = api(200);
    const port = server.port;
    server.stop(true);
    put(app, '.env', `PORT=${port}\n`);
    const r = await bashAsync(localReadyScript(app, 2, 0));
    expect([r.status, r.stdout]).toEqual([0, '000\n000\n']);
    expect(localReadyVerdict(r.stdout, 2)).toBe('down');
  });

  test('the verdict: up only when every try answered 200; unknown when the answers are not all there', () => {
    expect(localReadyVerdict('200\n200\n200\n')).toBe('up');
    // An api that crashes and restarts answers now and then.
    expect(localReadyVerdict('200\n000\n200\n')).toBe('down');
    expect(localReadyVerdict('000\n000\n000\n')).toBe('down');
    expect(localReadyVerdict('502\n502\n502\n')).toBe('down');
    expect(localReadyVerdict('none\nnone\nnone\n')).toBe('unknown');
    expect(localReadyVerdict('200\n200\n')).toBe('unknown');
    expect(localReadyVerdict('')).toBe('unknown');
    expect(localReadyVerdict('ssh: connect to host: Connection timed out')).toBe('unknown');
  });
});

describe('OPS-32: the database checks keep the password off the command line', () => {
  /** A psql on PATH that prints what it was given and what it found in the environment. */
  function fakePsql(): string {
    const bin = mkdtempSync(join(tmpdir(), 'deploy-psql-'));
    dirs.push(bin);
    put(
      bin,
      'psql',
      '#!/usr/bin/env bash\nprintf \'argv:%s\\n\' "$*"\nprintf \'env:%s\\n\' "${PGPASSWORD:-}"\n',
    );
    chmodSync(join(bin, 'psql'), 0o755);
    return bin;
  }
  function check(app: string, bin: string) {
    const script = [
      'set -e',
      ...databaseUrlLines(app),
      'psql "$PG_URL_NOPASS" -tAc "SELECT 1"',
    ].join('\n');
    return spawnSync('bash', ['-c', script], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PGPASSWORD: '' },
    });
  }

  test('psql gets the URL without its password; the password goes in PGPASSWORD', () => {
    const { app } = liveTree();
    put(
      app,
      '.env',
      'PORT=3000\nDATABASE_URL="postgres://compass:p%40ss:w0rd@db.local:5432/compass"\n',
    );
    const r = check(app, fakePsql());
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(
      'argv:postgres://compass@db.local:5432/compass -tAc SELECT 1\nenv:p@ss:w0rd\n',
    );
  });

  test('no DATABASE_URL in the server .env: the check fails before psql', () => {
    const { app } = liveTree();
    put(app, '.env', 'PORT=3000\n');
    const r = check(app, fakePsql());
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('no DATABASE_URL');
  });
});

describe('the new worker reads the server .env before the migrations (COREAPI-27)', () => {
  /** A server tree with this repo's worker and `env` as its .env. */
  function treeWith(env: string) {
    const home = mkdtempSync(join(tmpdir(), 'deploy-remote-'));
    dirs.push(home);
    const app = join(home, 'compass-alpha');
    mkdirSync(join(app, 'apps'), { recursive: true });
    symlinkSync(join(ROOT, 'apps/worker'), join(app, 'apps/worker'));
    put(app, '.env', env);
    return app;
  }
  /** Run as a step does: bash, with none of this test run's own settings. */
  const run = (app: string) =>
    spawnSync('bash', ['-c', workerSettingsScript(app, process.execPath)], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' },
    });

  test('settings the worker reads pass, and no value is printed', () => {
    const r = run(
      treeWith(
        'DATABASE_URL=postgres://u:secret-pw@db:5432/x\nBOT_DELIVERY_ENABLED=true\nTELEGRAM_BOT_TOKEN=1:x\n',
      ),
    );
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('worker settings: ok');
    expect(r.stdout + r.stderr).not.toContain('secret-pw');
  });

  test('a setting it cannot read fails the step by name, without its value', () => {
    const r = run(
      treeWith('DATABASE_URL=postgres://u:secret-pw@db:5432/x\nBOT_DELIVERY_ENABLED=yes-please\n'),
    );
    expect(r.status).toBe(1);
    // remoteStepError shows a failed step's last line on stderr.
    expect(r.stderr.trim().split('\n').pop()).toContain('BOT_DELIVERY_ENABLED');
    expect(r.stdout + r.stderr).not.toContain('yes-please');
    expect(r.stdout + r.stderr).not.toContain('secret-pw');
  });

  // Plan 2.2: half a relay used to start the worker with delivery off.
  test('a relay address without its key fails the step before the restart', () => {
    const r = run(
      treeWith(
        'DATABASE_URL=postgres://u:secret-pw@db:5432/x\nTG_RELAY_URL=https://relay.example\n',
      ),
    );
    expect(r.status).toBe(1);
    expect(r.stderr.trim().split('\n').pop()).toContain('COMPASS_RELAY_KEY');
    expect(r.stdout + r.stderr).not.toContain('secret-pw');
  });

  test('a server without a .env fails the step', () => {
    const app = treeWith('');
    rmSync(join(app, '.env'));
    expect(run(app).status).not.toBe(0);
  });
});
