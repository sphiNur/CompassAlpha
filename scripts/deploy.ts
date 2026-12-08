/**
 * One-button deploy + verify.
 *
 *   bun run scripts/deploy.ts                       # ship + verify
 *   bun run scripts/deploy.ts --dry                 # only verify; don't ship
 *   bun run scripts/deploy.ts --force               # ship an unreproducible tree
 *   bun run scripts/deploy.ts --allow-active-run    # ship during a live run
 *   bun run scripts/deploy.ts --allow-stale-backup  # ship without a recent backup
 *   bun run scripts/deploy.ts --skip-rls-check      # ship without the DB role check
 *   bun run scripts/deploy.ts --allow-toolchain-drift # ship to a server off the pinned bun/pnpm/node
 *   bun run scripts/deploy.ts --rollback --dry      # show the release a rollback would restore
 *   bun run scripts/deploy.ts --rollback            # put the previous release back + verify
 *
 * The two override flags exist because this script ships a WORKING
 * DIRECTORY rather than a git ref, and both gates protect against that:
 *
 *   --force            skips the provenance gates (clean tree, on main,
 *                      the tip of origin/main, green CI for it, not older
 *                      than the live release). The release sha is then
 *                      suffixed `-unverified` so /health/version cannot
 *                      claim a provenance the artifact does not have.
 *   --allow-active-run skips the check for a run in purchasing/delivering.
 *                      The api restart forces a reload on every live
 *                      client, which discards prices a purchaser has
 *                      typed but not yet committed.
 *
 * Two more skip a server check (review OPS-02, OPS-04, 2026-11):
 *
 *   --allow-stale-backup ships although the nightly backup looks broken
 *                      or could not be checked.
 *   --skip-rls-check   ships although step 0.8 could not confirm that the
 *                      database role is subject to row-level security.
 *   --allow-toolchain-drift ships although step 0.9 found the server's
 *                      bun, pnpm or node off the repository's pins
 *                      (review OPS-21), or could not ask.
 *
 * A check that cannot run stops the deploy, the same as a check that
 * fails (review OPS-03, OPS-04). It used to print a warning and go on, or
 * pass outright.
 *
 * Pipeline:
 *   0. Provenance gates (local) + no-active-run pre-flight (server)
 *   0.5 Unit tests (local) — a red suite stops here, before shipping
 *   1. the release, from git: the files git sees in this checkout, never
 *      an ignored one or an .env (scripts/lib/release.ts)
 *   2. rsync the changed files to a staging copy on the server and build
 *      the tarball there (2026-11-06: the link is slow and lossy); where
 *      rsync is missing (or on Windows), scp the whole tarball
 *   2.5 keep the live release as /home/ubuntu/compass-alpha.prev.tar.gz
 *      (the rollback target — see "Rollback" below)
 *   3. extract over /home/ubuntu/compass-alpha (in place; no downtime
 *      until the api restart in step 4c), then remove the files the live
 *      release shipped and this one does not (its list: .release-files)
 *   3.6 pnpm exec vite build --outDir dist.next (it needs no database,
 *      so it runs before the migrations)
 *   3.7 when a migration is pending, a backup (compass-backup.service),
 *      then the migrations
 *   4b. give the new bundle the hashed files of the last two releases, so
 *      a page opened before the deploy still finds its chunks, and
 *      swap the new bundle into place (dist → dist.prev, dist.next →
 *      dist). The api reads web/dist/build-id.txt for /health/version so
 *      running clients see a version mismatch and prompt reload.
 *   4c. systemctl restart compass-api compass-worker, then wait for
 *      /health/ready through the public URL. When it does not answer and
 *      the api does not answer on the server itself either, the release
 *      kept in step 2.5 is put back and restarted, and the deploy fails.
 *   6. Run server-side tRPC smoke locally against the public URL
 *   7. Run browser smoke locally against the public URL
 *   8. If either fails, exit non-zero; the deploy is "live" but you know
 *      something's broken.
 *
 * Rollback (N9, 2026-10-30): `--rollback` ships nothing. It puts the
 * release kept in step 2.5 back over the live tree (code + web bundle;
 * the server's .env files are never part of it), reinstalls that
 * release's lockfile, refreshes the units, restarts api + worker and runs
 * the same checks as a deploy (steps 4c–8). It does NOT undo migrations
 * (see docs/RUNBOOK.md "Roll back a bad deploy"). Only one release is
 * kept: the next deploy replaces it with whatever is live at that moment.
 *
 * Host keys (N9): ssh/scp verify the server against
 * infra/deploy/known_hosts (override: COMPASS_DEPLOY_KNOWN_HOSTS) and
 * refuse a host that is not pinned there, or presents another key.
 *
 * The reason smoke runs LOCALLY hitting the PUBLIC URL: that's the same
 * code path real users take, including Cloudflare + nginx + the same
 * cached HTML headers. If it passes here it'll pass on the iPhone.
 *
 * NOT in this pipeline (one-time, separate install):
 *   - infra/backup/{compass-backup.sh,.service,.timer} — nightly Postgres
 *     backup. After the first deploy that ships infra/backup/, run on the
 *     server:
 *         sudo bash /home/ubuntu/compass-alpha/infra/backup/install.sh
 *     The installer symlinks the systemd units, so subsequent deploys
 *     pick up edits to the .sh / .service / .timer files automatically
 *     after a `sudo systemctl daemon-reload`. See docs/RUNBOOK.md
 *     "Backups" for verify + restore commands.
 */
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitUntilReady } from './lib/liveSite';
import { ciProblemFor, liveReleaseAt, runGh } from './lib/provenance';
import { nextReleaseName, releaseDay } from './lib/releaseName';
import { RSYNC_FLAGS, releaseTree, unpackRelease, writeRelease } from './lib/release';
import {
  APP_DIR,
  DEPLOY_TARBALL,
  PREV_TARBALL,
  RELEASE_TOP,
  STAGE_DIR,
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
  staleWorkspacesScript,
  sshOptions,
  stageSeedScript,
  swapWebBundleScript,
  stageTarScript,
  toolchainProblems,
  toolchainScript,
  unitsScript,
  workerSettingsScript,
} from './lib/deployRemote';
import { UNIT_TEST_DIRS, unitGateEnv } from './lib/testTargets';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(__dirname); // .../CompassAlpha

/**
 * Deploy target (M3.18, launch hardening 2026-05-16).
 *
 * Previously HOST + KEY were hard-coded — the production IP entered
 * version control, and the SSH key was assumed to sit one dir up
 * from the repo. Both were findings in the launch audit. Now both
 * read from env, with a fallback to `~/.ssh/compass_alpha.pem`
 * (the recommended canonical location for the deploy key).
 *
 * Set these in your shell profile:
 *   export COMPASS_DEPLOY_HOST=ubuntu@compass-pro.com
 *   export COMPASS_DEPLOY_KEY=$HOME/.ssh/compass_alpha.pem
 */
const HOST = process.env.COMPASS_DEPLOY_HOST;
if (!HOST) {
  console.error(
    'COMPASS_DEPLOY_HOST is not set.\n' +
      '  Set: export COMPASS_DEPLOY_HOST=ubuntu@<host-or-ip>\n' +
      '  Example: export COMPASS_DEPLOY_HOST=ubuntu@compass-pro.com',
  );
  process.exit(2);
}
const KEY =
  process.env.COMPASS_DEPLOY_KEY ??
  join(process.env.USERPROFILE ?? process.env.HOME ?? '', '.ssh', 'compass_alpha.pem');

/**
 * The public URL the smokes test (they refuse to run without it). Review
 * OPS-05/OPS-08 (2026-11): read up front, so a deploy without it stops
 * before shipping instead of at the smoke, and the live release can be
 * read before anything changes.
 */
const BASE = process.env.COMPASS_BASE?.replace(/\/+$/, '');

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const ROLLBACK = args.has('--rollback');
const KNOWN_HOSTS = knownHostsFile(ROOT);
const SSH_OPTS = sshOptions(KEY, KNOWN_HOSTS);

function step(label: string) {
  console.log(`\n\x1b[36m▶ ${label}\x1b[0m`);
}

/**
 * Review OPS-07 (2026-11): how long one command may take. Nothing had a
 * limit, and on the lossy link to the server a connection that died
 * quietly left the deploy hanging for good. A command that runs over is
 * killed and fails the step like any other failure. The ssh keepalives in
 * sshOptions() notice a dead connection within two minutes.
 */
const MINUTE = 60_000;
const LIMIT = {
  /** Local commands and a remote step: install, build, migrate, extract. */
  step: 20 * MINUTE,
  /** One rsync attempt over the slow link. */
  rsync: 30 * MINUTE,
  /** The whole tarball over the slow link (20+ minutes has happened). */
  scp: 60 * MINUTE,
  /** Each smoke. */
  smoke: 10 * MINUTE,
};

/** `err`, or for a command killed at its limit, an error that says so. */
function overLimit(err: unknown, cmd: string, limitMs: number): unknown {
  if ((err as NodeJS.ErrnoException).code !== 'ETIMEDOUT') return err;
  return new Error(`${cmd.split(' ')[0]} did not finish within ${limitMs / MINUTE} min`);
}
/** " (stopped after N min)" for a spawnSync child killed at its limit. */
function stoppedNote(child: { error?: Error }, limitMs: number): string {
  return (child.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT'
    ? ` (stopped after ${limitMs / MINUTE} min)`
    : '';
}

function run(cmd: string, opts?: { cwd?: string; quiet?: boolean; timeoutMs?: number }): void {
  if (!opts?.quiet) console.log(`  $ ${cmd}`);
  const timeout = opts?.timeoutMs ?? LIMIT.step;
  try {
    execSync(cmd, { cwd: opts?.cwd ?? ROOT, stdio: opts?.quiet ? 'pipe' : 'inherit', timeout });
  } catch (err) {
    throw overLimit(err, cmd, timeout);
  }
}
function runCapture(cmd: string, opts?: { cwd?: string; timeoutMs?: number }): string {
  const timeout = opts?.timeoutMs ?? LIMIT.step;
  try {
    return execSync(cmd, { cwd: opts?.cwd ?? ROOT, encoding: 'utf8', timeout });
  } catch (err) {
    throw overLimit(err, cmd, timeout);
  }
}
/**
 * Run a command on the deploy host.
 *
 * The payload is base64'd rather than quoted (2026-07-26). `execSync`
 * spawns through the platform shell — cmd.exe on Windows, which is where
 * this script is actually run from — and cmd.exe does not understand the
 * POSIX quoting that `JSON.stringify` produces. Any remote command
 * containing a single quote was silently shredded into fragments that
 * cmd.exe then tried to execute as programs:
 *
 *     bash: -c: line 1: unexpected EOF while looking for matching `"'
 *     'run_index' is not recognized as an internal or external command
 *
 * Every affected caller happens to be a VERIFICATION step wrapped in
 * try/catch, so this failed OPEN: the dev-auth-bypass grep, the
 * BYPASSRLS probe and the in-flight-run pre-flight all logged a warning
 * about psql and let the deploy proceed. Checks that cannot run are
 * worse than no checks, because they read as green.
 *
 * Base64 puts nothing but [A-Za-z0-9+/=] on the command line, so no
 * shell on either side has anything to misparse.
 *
 * Review OPS-07 (2026-11): the server ends the step before this side
 * gives up on it, and runs one step at a time (remoteCommand()).
 */
function ssh(cmd: string, timeoutMs = LIMIT.step): string {
  const secs = serverLimitSecs(timeoutMs);
  try {
    return runCapture(`ssh ${SSH_OPTS} ${HOST} "${remoteCommand(cmd, secs)}"`, { timeoutMs });
  } catch (err) {
    throw remoteStepError(err, secs);
  }
}

/** rsync here and on the server (not on Windows: cmd.exe quoting, no rsync). */
function canRsync(): boolean {
  if (process.platform === 'win32') return false;
  if (spawnSync('rsync', ['--version'], { stdio: 'pipe' }).status !== 0) return false;
  try {
    ssh('command -v rsync');
    return true;
  } catch {
    return false;
  }
}

/**
 * Send the unpacked release (`source`) to the staging copy. Files are
 * compared by checksum (-c): every unpacked release has new times, and
 * the seeded copy has tar's whole-second ones. The link drops packets, so
 * a broken transfer is resumed (--partial) up to three times.
 */
function rsyncWithRetry(source: string): void {
  const cmd = [
    `rsync ${RSYNC_FLAGS}`,
    `-e 'ssh ${SSH_OPTS}'`,
    `"${source}/"`,
    `${HOST}:${STAGE_DIR}/${RELEASE_TOP}/`,
  ].join(' ');
  for (let attempt = 1; ; attempt++) {
    try {
      const out = runCapture(cmd, { timeoutMs: LIMIT.rsync });
      const sent = out.match(/Total bytes sent: ([\d,.]+)/)?.[1];
      const files = out.match(/Number of regular files transferred: ([\d,.]+)/)?.[1];
      console.log(`  sent ${sent ?? '?'} bytes, ${files ?? '?'} files changed`);
      return;
    } catch (err) {
      if (attempt >= 3) throw err;
      console.warn(`  rsync attempt ${attempt} failed, retrying…`);
    }
  }
}

if (!existsSync(KEY)) {
  console.error(`SSH key not found at ${KEY}`);
  process.exit(2);
}

// N9 (2026-10-30): this used to pass StrictHostKeyChecking=no, so
// whatever answered on the deploy address got the session — and with it
// the production .env and sudo. Refuse up front, with a clear message,
// when the target is not pinned (ssh itself refuses a changed key).
{
  const pinned = spawnSync('ssh-keygen', ['-F', hostName(HOST), '-f', KNOWN_HOSTS], {
    stdio: 'pipe',
  });
  if (pinned.status !== 0) {
    console.error(`\x1b[31m✖ ${hostName(HOST)} has no pinned host key in ${KNOWN_HOSTS}.\x1b[0m`);
    console.error("  Get the server's key fingerprints from the provider console (not over");
    console.error('  the network you are deploying through), compare them with');
    console.error(`    ssh-keyscan ${hostName(HOST)} | ssh-keygen -lf -`);
    console.error(`  and only then append \`ssh-keyscan -H ${hostName(HOST)}\` (hashed names: the`);
    console.error('  repo is public) to that file, or point COMPASS_DEPLOY_KNOWN_HOSTS at a');
    console.error('  file that has them.');
    process.exit(2);
  }
}

/**
 * `--rollback --dry`: say which release a rollback would restore, change
 * nothing. Read-only on the server.
 */
if (ROLLBACK && DRY) {
  step('rollback target (dry: nothing is changed)');
  try {
    console.log(ssh(describeSnapshotScript()));
  } catch (err) {
    console.error(`\x1b[31m✖ no usable previous release: ${(err as Error).message}\x1b[0m`);
    process.exit(1);
  }
  process.exit(0);
}

if (!BASE) {
  console.error('COMPASS_BASE is not set (the public URL the smokes test).');
  console.error('  Set: export COMPASS_BASE=https://<the public app URL>');
  process.exit(2);
}

/** Whether commit `a` is `b` or in its history (false when either is unknown). */
function isAncestor(a: string, b: string): boolean {
  return spawnSync('git', ['merge-base', '--is-ancestor', a, b], { cwd: ROOT }).status === 0;
}

/**
 * Provenance gates (2026-07-26).
 *
 * This script tars the WORKING DIRECTORY, not a git ref, and extracts it
 * server-side with `--strip-components=1` and no `--delete`. Three
 * consequences that bit us:
 *
 *   - uncommitted (or unpushed) code ships to production and exists
 *     nowhere else;
 *   - deploying from a different branch leaves the union of both trees
 *     on disk, because files deleted in the repo are never removed on
 *     the server (this is live right now: `main` split RunPage.tsx into
 *     apps/web/src/pages/runs/*, a branch that predates the split would
 *     restore the monolith and orphan the split tree beside it);
 *   - `/health/version` reports whatever HEAD said on the dev box, so a
 *     sha that looks clean can describe a tree nobody can reconstruct.
 *
 * So: refuse to ship anything that isn't a committed, pushed commit on
 * main. `--force` overrides for a genuine emergency, and when it does,
 * the release sha is suffixed so the version endpoint cannot claim a
 * provenance the artifact does not have.
 *
 * Review OPS-05/OPS-06 (2026-11): "pushed" meant "an ancestor of
 * origin/main", so a checkout that had not pulled shipped an older main
 * over the live one, and migrations do not go back. Now HEAD must be the
 * tip of origin/main as fetched now, CI must have passed for it, and the
 * live release must be in its history.
 */
async function provenanceGates(): Promise<string> {
  const gitBranch = runCapture('git rev-parse --abbrev-ref HEAD').trim();
  const gitDirty = runCapture('git status --porcelain').trim();
  const provenanceProblems: string[] = [];

  if (gitDirty) {
    provenanceProblems.push(
      `working tree is dirty (${gitDirty.split('\n').length} file(s)) — commit or stash first`,
    );
  }
  if (gitBranch !== 'main') {
    provenanceProblems.push(`HEAD is on "${gitBranch}", not main`);
  }
  try {
    execSync('git fetch origin main --quiet', { cwd: ROOT, stdio: 'pipe', timeout: 2 * MINUTE });
  } catch {
    provenanceProblems.push('could not fetch origin/main, so HEAD may not be the newest main');
  }
  const head = runCapture('git rev-parse HEAD').trim();
  const tip = runCapture('git rev-parse origin/main').trim();
  if (head !== tip) {
    provenanceProblems.push(
      isAncestor(head, tip)
        ? `HEAD is behind origin/main (${tip.slice(0, 12)}) — pull first`
        : 'HEAD is not on origin/main — push and merge it first',
    );
  }
  // The release the site runs must not be newer than this one. A forced
  // release (-unverified) may be off main; the tip of main replaces it.
  const live = await liveReleaseAt(BASE!);
  if (!live) {
    console.log(
      `  \x1b[33m⚠ could not read the live release from ${BASE}/health/version — not compared\x1b[0m`,
    );
  } else if (live.verified && !isAncestor(live.sha, head)) {
    provenanceProblems.push(
      `the site runs ${live.sha}, which is not in HEAD's history — this would take it back`,
    );
  }
  // CI has to have tested exactly this commit (asked only when nothing
  // else is wrong: otherwise --force is needed anyway).
  if (provenanceProblems.length === 0) {
    const problem = ciProblemFor(head, runGh(ROOT));
    if (problem) provenanceProblems.push(problem);
  }

  const FORCED = provenanceProblems.length > 0;
  if (FORCED) {
    const bullets = provenanceProblems.map((p) => `    • ${p}`).join('\n');
    if (!args.has('--force')) {
      console.error('\x1b[31m✖ Refusing to deploy — this artifact is not reproducible:\x1b[0m');
      console.error(bullets);
      console.error('\n  Fix the above, or re-run with --force if you accept shipping');
      console.error('  code that exists only on this machine.');
      process.exit(2);
    }
    console.log('\x1b[33m⚠ --force: shipping an unreproducible artifact:\x1b[0m');
    console.log(bullets);
  }

  const releaseSha =
    runCapture('git rev-parse --short=12 HEAD').trim() + (FORCED ? '-unverified' : '');

  // The name people read (Settings, client logs, the GitHub tag): the day
  // and its number that day, past the live release and the day's tags.
  releaseName = nextReleaseName(releaseDay(new Date()), [live?.name, ...releaseTagsOnOrigin()]);

  console.log(`Release sha: ${releaseSha}`);
  console.log(`Release name: ${releaseName}`);
  console.log(`Branch: ${gitBranch}`);
  return releaseSha;
}

/** The release tags (`v2026.12.08-1`) on origin; none when it cannot be asked. */
function releaseTagsOnOrigin(): string[] {
  const r = spawnSync('git', ['ls-remote', '--tags', '--refs', 'origin', 'v2*'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: MINUTE,
  });
  if (r.status !== 0) {
    console.log('  \x1b[33m⚠ could not list the release tags on origin\x1b[0m');
    return [];
  }
  return r.stdout
    .split('\n')
    .map((line) => line.split('refs/tags/')[1]?.trim() ?? '')
    .filter(Boolean);
}

/**
 * Tags the deployed commit `v<name>` on origin. A failure only warns:
 * the release is live either way, and the name is in its bundle.
 */
function tagRelease(name: string): void {
  const tag = `v${name}`;
  const head = runCapture('git rev-parse HEAD').trim();
  const made = spawnSync('git', ['tag', '-a', tag, head, '-m', `release ${name}`], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const pushed =
    made.status === 0
      ? spawnSync('git', ['push', 'origin', `refs/tags/${tag}`], {
          cwd: ROOT,
          encoding: 'utf8',
          timeout: 2 * MINUTE,
        })
      : made;
  if (pushed.status === 0) console.log(`  ✓ tagged ${head.slice(0, 12)} as ${tag} on origin`);
  else
    console.log(
      `  \x1b[33m⚠ could not tag the release ${tag}: ${(pushed.stderr || '').trim().split('\n')[0]}\x1b[0m`,
    );
}
/** The release's name (scripts/lib/releaseName.ts), set by provenanceGates. */
let releaseName = '';
// A rollback ships nothing from this machine, so provenance is moot.
const releaseSha = ROLLBACK ? '' : await provenanceGates();
/** The build the smoke must find live (a rollback learns it after the restore). */
let expectedSha = DRY ? '' : releaseSha;
/** The server's time just before step 4c restarted the api. */
let restartedAt = '';
/**
 * Plan 2.5 (2026-11-23): the migrations this deploy applied. A put-back
 * after a failed start leaves them in place, and the previous release then
 * runs on a schema it was not written for; /health/ready only pings the
 * database, so the deploy now runs the server smoke against it.
 */
let appliedMigrations: string[] = [];

/**
 * Pre-flight: never swap the frontend out from under a purchaser who is
 * standing in the market (2026-07-26).
 *
 * The web swap in step 4b bumps web/dist/build-id.txt, so every live
 * client sees a version mismatch and gets a reload prompt. A PurchaseRow
 * holds the typed qty/price in LOCAL component state until the ✓ commits
 * it — a reload mid-row silently discards whatever the purchaser has
 * entered but not saved, and they are unlikely to notice which row it
 * was. That is a data-integrity event, not a developer inconvenience.
 *
 * `planned` runs are not blocking: nothing is being typed yet.
 *
 * `amending` IS blocking, and was missing here until 2026-07-27. It is a
 * super-admin reopening a FINISHED run to correct its records, which is
 * the same unsaved-input risk as `purchasing` and touches money that has
 * already been settled. The gap showed up in the only way these things
 * ever do — a deploy that reported "no run in purchasing/delivering" and
 * restarted the api 8 seconds after a RunReopened, with the matching
 * RunRefinalized landing 31 seconds later on the new build. It happened
 * to survive. The check was simply not looking.
 */
if (!DRY && !args.has('--allow-active-run')) {
  step('0. pre-flight: no run is mid-flight');
  try {
    const out = ssh(
      [
        'set -e',
        ...databaseUrlLines(),
        // RLS is fail-closed: as the app role with no org/system context this
        // SELECT returns zero rows, so the gate never fired. Read in the
        // maintenance system context (transaction-local), like docs/RUNBOOK.md.
        `psql "$PG_URL_NOPASS" -qtA -v ON_ERROR_STOP=1 -c "BEGIN" -c "SET LOCAL app.system_context = 'maintenance'" -c "SELECT run_date || ' #' || run_index || ' (' || status || ')' FROM read_model.market_runs_v WHERE status IN ('purchasing','delivering','amending')" -c "COMMIT"`,
      ].join('\n'),
    );
    const active = out
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (active.length > 0) {
      console.error('\x1b[31m✖ Refusing to deploy — a run is in progress:\x1b[0m');
      for (const a of active) console.error(`    • ${a}`);
      console.error('\n  Restarting the api forces a reload prompt on every live client,');
      console.error('  which discards any price a purchaser has typed but not yet saved.');
      console.error('  Wait for the run to finish, or re-run with --allow-active-run.');
      process.exit(1);
    }
    console.log('  ✓ no run in purchasing/delivering/amending');
  } catch (err) {
    // Review OPS-04 (2026-11): this was a warning, and the deploy went on to
    // restart the api under a purchaser who might be typing prices.
    console.error('\x1b[31m✖ Refusing to deploy — could not check for a run in progress:\x1b[0m');
    console.error('  ' + String((err as Error).message ?? err));
    console.error('  Fix psql on the server, or re-run with --allow-active-run if you know');
    console.error('  no run is being purchased, delivered or amended.');
    process.exit(1);
  }
}

// Review OPS-08 (2026-11): the browser smokes run after the restart, and a
// machine that cannot start their browser used to find out only then. A
// rollback goes ahead without it: the old release back matters more than
// the checks after it.
step('0.4. the browser the smokes use starts here');
{
  const limit = 2 * MINUTE;
  const browser = spawnSync(
    'node',
    ['--experimental-strip-types', join(__dirname, 'check-browser.ts')],
    { stdio: 'inherit', timeout: limit },
  );
  if (browser.status !== 0) {
    const why = `the browser smokes could not run here${stoppedNote(browser, limit)}`;
    const fix = [
      '  Install their browser (npx playwright install chromium), or set',
      '  PLAYWRIGHT_CHANNEL=chrome to use an installed Google Chrome.',
    ];
    if (!ROLLBACK) {
      console.error(`\x1b[31m✖ Refusing to deploy — ${why}.\x1b[0m`);
      for (const line of fix) console.error(line);
      process.exit(1);
    }
    console.log(`  \x1b[33m⚠ rolling back anyway, but ${why}.\x1b[0m`);
    for (const line of fix) console.log(line);
  }
}

// A rollback ships nothing, so there is nothing new to test.
if (!ROLLBACK) {
  step('0.5. unit tests (before anything is shipped)');
  // This ran AFTER the api restart, so a red suite was reported on a release
  // that was already live. PG-backed tests are skipped here (prod PG isn't
  // reachable from the dev box); CI runs them on every push.
  //
  // 2026-10-21: paths are RELATIVE to ROOT (bun 1.1.x treats an absolute
  // directory argument as an entry point and fails with ModuleNotFound).
  // OPS-16 (2026-11-10): the list is CI's unit job, from lib/testTargets.
  // The environment (NODE_ENV=test, as in CI, and placeholders for what
  // apps/api reads at import time) is unitGateEnv's, beside the list.
  const tt = spawnSync('bun', ['test', ...UNIT_TEST_DIRS], {
    stdio: 'inherit',
    cwd: ROOT,
    timeout: LIMIT.step,
    env: unitGateEnv(process.env),
  });
  if (tt.status !== 0) {
    console.error(
      `\x1b[31m✖ unit tests FAILED${stoppedNote(tt, LIMIT.step)} — nothing was deployed\x1b[0m`,
    );
    process.exit(1);
  }
}

/**
 * Review OPS-02 (2026-11-09): a deploy runs migrations, and the way back
 * from a bad one is last night's dump. Backups failed silently twice (CRLF
 * in the script; from 2026-08 to 2026-11 the backup role could not read a
 * new table) and nothing looked. A rollback is an emergency and is not
 * held up by this.
 */
if (!DRY && !ROLLBACK) {
  step("0.6. pre-flight: last night's backup");
  try {
    const problem = backupProblem(ssh(backupHealthScript()));
    if (problem && !args.has('--allow-stale-backup')) {
      console.error(`\x1b[31m✖ Refusing to deploy — ${problem}.\x1b[0m`);
      console.error('  A deploy runs migrations; without a recent dump there is no way back');
      console.error('  from a bad one. Look at: journalctl -u compass-backup.service -n 50');
      console.error('  (infra/backup/, docs/RUNBOOK.md). Deploy anyway: --allow-stale-backup.');
      process.exit(1);
    }
    console.log(
      problem
        ? `  \x1b[33m⚠ --allow-stale-backup: ${problem}\x1b[0m`
        : '  ✓ backup timer running, last run ok, newest dump under 26 hours old',
    );
  } catch (err) {
    // Review OPS-04 (2026-11): a check that cannot run is not a pass.
    if (!args.has('--allow-stale-backup')) {
      console.error("\x1b[31m✖ Refusing to deploy — could not check last night's backup:\x1b[0m");
      console.error('  ' + String((err as Error).message ?? err));
      console.error('  Deploy anyway: --allow-stale-backup.');
      process.exit(1);
    }
    console.log(
      `  \x1b[33m⚠ --allow-stale-backup: couldn't check the backups: ${(err as Error).message}\x1b[0m`,
    );
  }
}

/**
 * Read-only checks of the server's own state (its .env files, its database
 * role). Review OPS-01 (2026-11-09): they used to run after the new release
 * was extracted and migrated, so a failed check left the server changed.
 * Nothing they read is part of a release, so they run before the upload.
 */
if (!DRY) {
  step('0.7. verify no dev auth bypass in any server .env (P0-3 defense in depth)');
  // vite.config.ts and apps/web/src/app/auth/launch.ts already keep the mock initData
  // from reaching production code paths, but we belt-and-braces here:
  // refuse to deploy if any server-side .env file (root, apps/web, etc.)
  // carries the dev override. M3.25 (2026-05-18 incident #2) extended
  // this from a single-file grep to cover apps/*/env.
  let bypassFiles: string[];
  try {
    bypassFiles = devBypassFiles(ssh(devBypassScript()));
  } catch (err) {
    // Review OPS-03 (2026-11): the old check passed whenever grep failed.
    console.error("\x1b[31m✖ couldn't check the server .env files — aborting deploy.\x1b[0m");
    console.error('  ' + String((err as Error).message ?? err));
    process.exit(1);
  }
  if (bypassFiles.length > 0) {
    console.error(
      '\x1b[31m✖ Server .env file(s) carry VITE_DEV_MOCK_INIT_DATA — aborting deploy.\x1b[0m',
    );
    console.error('  Offending file(s): ' + bypassFiles.join(', '));
    console.error('  Unset on the server before deploying.');
    process.exit(1);
  }
  console.log('  ✓ no server .env file sets VITE_DEV_MOCK_INIT_DATA');

  step('0.75. verify the server .env keeps production on (review OPS-22)');
  // systemd applies the .env over the units' NODE_ENV=production, so an
  // .env copied from .env.example switched off every production-only
  // guard (bulk purge, dev login) without a word. No flag skips this: put
  // the .env right instead.
  let envProblems: string[];
  try {
    envProblems = productionEnvProblems(ssh(productionEnvScript()));
  } catch (err) {
    console.error(
      "\x1b[31m✖ couldn't read the production switches in the server .env — aborting deploy.\x1b[0m",
    );
    console.error('  ' + String((err as Error).message ?? err));
    process.exit(1);
  }
  if (envProblems.length > 0) {
    console.error(
      '\x1b[31m✖ The server .env would run production as development — aborting deploy.\x1b[0m',
    );
    for (const p of envProblems) console.error(`  ${p}`);
    console.error(`  Fix ${APP_DIR}/.env on the server (docs/RUNBOOK.md, "Production switches").`);
    process.exit(1);
  }
  console.log('  ✓ the server .env leaves NODE_ENV and COMPASS_RELEASE_CHANNEL at production');

  step('0.8. verify PG role "compass" does not BYPASSRLS (defense in depth)');
  // RLS policies are useless if the connecting role bypasses them, and a
  // superuser ignores them as completely, FORCE or not. psql is available
  // on the server; reads DATABASE_URL from .env. Review OPS-04 (2026-11): a
  // superuser and a failed psql were warnings, so a deploy went out with
  // RLS not applying. Both now stop it, unless --skip-rls-check.
  let problem: string | null;
  let ran = true;
  try {
    problem = rlsRoleProblem(
      ssh(
        [
          'set -e',
          ...databaseUrlLines(),
          `psql "$PG_URL_NOPASS" -tAc "SELECT rolbypassrls::text || ',' || rolsuper::text FROM pg_roles WHERE rolname = current_user"`,
        ].join('\n'),
      ),
    );
  } catch (err) {
    ran = false;
    problem = `the check did not run (psql failed): ${(err as Error).message}`;
  }
  if (problem && !args.has('--skip-rls-check')) {
    console.error(`\x1b[31m✖ Refusing to deploy — ${problem}.\x1b[0m`);
    if (ran) {
      console.error('  The app must connect as a plain role (NOSUPERUSER NOBYPASSRLS) that does');
      console.error('  not own the tables. On the DB host, as a superuser:');
      console.error('    ALTER ROLE compass NOSUPERUSER NOBYPASSRLS;');
    } else {
      console.error('  Fix psql on the server first.');
    }
    console.error('  Deploy anyway: --skip-rls-check.');
    process.exit(1);
  }
  console.log(
    problem
      ? `  \x1b[33m⚠ --skip-rls-check: ${problem}\x1b[0m`
      : '  ✓ DB role is not a superuser and does not bypass RLS',
  );

  step('0.9. the server runs the bun, pnpm and node the repository pins');
  // Review OPS-21 (2026-11-10): "production, CI and dev run the same
  // versions" was kept by hand, and the server once ran bun 1.3.13 while
  // the repository said 1.1.38. A check that cannot run counts as failed.
  // A rollback goes ahead with a warning: the release it restores ran on
  // this server before.
  let drift: string[];
  try {
    drift = toolchainProblems(
      ssh(toolchainScript()),
      pinnedToolchain(
        readFileSync(join(ROOT, '.bun-version'), 'utf8'),
        readFileSync(join(ROOT, 'package.json'), 'utf8'),
      ),
    );
  } catch (err) {
    drift = [`the check did not run: ${(err as Error).message}`];
  }
  if (drift.length === 0) {
    console.log('  ✓ bun, pnpm and node on the server match .bun-version and package.json');
  } else if (args.has('--allow-toolchain-drift') || ROLLBACK) {
    const why = ROLLBACK ? 'rolling back anyway' : '--allow-toolchain-drift';
    for (const d of drift) console.log(`  \x1b[33m⚠ ${why}: ${d}\x1b[0m`);
  } else {
    console.error(
      '\x1b[31m✖ Refusing to deploy — the server does not run the pinned toolchain:\x1b[0m',
    );
    for (const d of drift) console.error(`  ${d}`);
    console.error(
      '  Install the pinned versions on the server (docs/RUNBOOK.md), or bump the pins',
    );
    console.error('  in the repository together. Deploy anyway: --allow-toolchain-drift.');
    process.exit(1);
  }
}

/** Shell script: install exactly the dependencies the tree on disk locks. */
/**
 * Shell script: the migration runner of the release on disk. `--pending`
 * only lists what it would apply (review OPS-10).
 */
function migrateScript(...flags: string[]): string {
  return [
    'export PATH=$HOME/.bun/bin:$PATH',
    `cd ${APP_DIR}`,
    ['pnpm --filter @compass/db migrate', ...flags, '2>&1'].join(' '),
  ].join(' && ');
}

function installScript(): string {
  // 2026-10-30: pipefail — `| tail -5` used to report tail's exit code, so
  // a failed install went on to restart the api on missing deps.
  return [
    'set -o pipefail',
    'export PATH=$HOME/.bun/bin:$PATH',
    `cd ${APP_DIR}`,
    // A workspace package only an earlier release had fails the frozen
    // install below (2026-11-12).
    staleWorkspacesScript(),
    // Frozen: the server must install exactly what CI tested, not
    // re-resolve and quietly rewrite the lockfile.
    'pnpm install --frozen-lockfile 2>&1 | tail -5',
  ].join(' && ');
}

/** Shell script: the systemd units and helpers from the tree on disk. */
/**
 * Review OPS-01 (2026-11-09): a step between the extract and the restart
 * failed. The disk has the new release while the api and worker still run
 * the old one; a crash or a reboot would have started the new code against
 * the old bundle, a database that was not migrated, or half-installed
 * dependencies. Put the release kept in step 2.5 back, with its own
 * dependencies and units, so the disk matches what runs again. Nothing is
 * restarted. If this fails too, `.deploy-incomplete` stays, and the next
 * deploy keeps the older snapshot instead of this tree.
 */
function abortAfterExtract(what: string, err: unknown): never {
  console.error(`\x1b[31m✖ ${what}\x1b[0m`);
  console.error(String((err as Error)?.message ?? err));
  step('undo. put the previous release back (nothing was restarted)');
  try {
    console.log('  ' + ssh(restoreScript()).trim());
    console.log(ssh(installScript()));
    ssh(unitsScript());
    console.error(
      '\x1b[33m  The previous release is back on disk; the running api and worker never changed.\x1b[0m',
    );
    console.error('  Migrations that already ran stay applied (they only go forward).');
  } catch (undoErr) {
    console.error(
      '\x1b[31m✖ putting the previous release back FAILED — do not restart the api or worker.\x1b[0m',
    );
    console.error('  Run: bun run scripts/deploy.ts --rollback');
    console.error(String((undoErr as Error)?.message ?? undoErr));
  }
  process.exit(1);
}

/**
 * 2026-11-12: a release whose api did not come up after the restart stayed
 * live for six and a half hours, the release before it waiting in the
 * snapshot (review OPS-01). So when the api does not answer through the
 * public URL after a restart, the deploy asks it on the server itself.
 * When it does not answer there either, the release is at fault: the
 * previous one is put back as `--rollback` would, restarted and waited for.
 * When it does answer there, the release stays: after `ready` (the public
 * URL did not answer) the way to it (nginx, the tunnel, the Worker) is at
 * fault and a rollback would not help; after `restart` (systemctl said a
 * unit did not come up) it is compass-worker, or an api start systemd
 * retried. Exits 1 either way: this release was not deployed.
 */
async function putBackAfterFailedStart(
  problem: string,
  after: 'restart' | 'ready',
): Promise<never> {
  console.error(`\x1b[31m✖ ${problem}\x1b[0m`);
  let local: string;
  try {
    local = ssh(localReadyScript()).trim();
  } catch (err) {
    local = String((err as Error)?.message ?? err).split('\n')[0]!;
  }
  const answers = local.replace(/\s+/g, ' ');
  const verdict = localReadyVerdict(local);
  if (verdict === 'up' && after === 'ready') {
    console.error('  The api answers /health/ready on the server itself, so the way to it');
    console.error('  (nginx, the tunnel, the Worker) is at fault, not the release; it stays.');
    console.error('  Once that is fixed, check it with scripts/smoke.ts against the public URL.');
    process.exit(1);
  }
  if (verdict === 'up') {
    console.error('  The api answers /health/ready on the server itself, so what did not come');
    console.error('  up is compass-worker, or an api start systemd retried; nothing was put');
    console.error('  back. Look at: sudo systemctl status compass-worker compass-api');
    console.error('  If the release is at fault: bun run scripts/deploy.ts --rollback');
    process.exit(1);
  }
  if (verdict === 'unknown') {
    console.error(`  Could not ask the api on the server (${answers}); nothing was put back.`);
    console.error('  If the release is at fault: bun run scripts/deploy.ts --rollback');
    process.exit(1);
  }
  console.error(
    `  On the server itself /health/ready answers ${answers} (000: nothing): the release is at fault.`,
  );
  step('undo. put the previous release back and restart it');
  try {
    console.log('  ' + ssh(describeSnapshotScript()).trim().replace(/\n/g, '\n  '));
    console.log('  ' + ssh(restoreScript()).trim().replace(/\n/g, '\n  '));
    console.log(ssh(installScript()));
    ssh(unitsScript());
    ssh(
      'sudo systemctl restart compass-api compass-worker && sleep 2 && sudo systemctl is-active compass-api compass-worker',
    );
  } catch (err) {
    console.error('\x1b[31m✖ putting the previous release back FAILED\x1b[0m');
    console.error(String((err as Error)?.message ?? err));
    console.error('  Run: bun run scripts/deploy.ts --rollback');
    process.exit(1);
  }
  const back = await waitUntilReady(BASE!);
  if (!back.ok) {
    console.error(`\x1b[31m✖ the previous release does not answer either: ${back.last}\x1b[0m`);
    console.error('  Look at the api on the server (journalctl -u compass-api) and the way to it.');
    process.exit(1);
  }
  console.error(
    `\x1b[33m✖ DEPLOY FAILED — the previous release is live again (${BASE}/health/ready answered after ${Math.round(back.afterMs / 1000)} s).\x1b[0m`,
  );
  if (appliedMigrations.length === 0) {
    console.error('  No migration was applied, so it runs on the schema it was written for.');
    console.error('  The smokes did not run against it: run scripts/smoke.ts to check it.');
    process.exit(1);
  }
  // Plan 2.5: it runs on the migrated schema now. The server smoke (any
  // release: no expected commit) says whether it still works there.
  console.error(`  Migrations this deploy applied stay applied: ${appliedMigrations.join(', ')}.`);
  step('undo. server-side smoke of the previous release on the migrated schema');
  const smoke = spawnSync('bun', ['run', join(__dirname, 'smoke.ts')], {
    stdio: 'inherit',
    // process.env, not smokeEnv: no expected commit or start time.
    env: process.env,
    timeout: LIMIT.smoke,
  });
  if (smoke.status === 0) {
    console.error('  ✓ the previous release passes the server smoke on the migrated schema.');
  } else {
    console.error(
      `\x1b[31m✖ the previous release FAILS the server smoke on the migrated schema${stoppedNote(smoke, LIMIT.smoke)}.\x1b[0m`,
    );
    console.error('  Fix forward with a release that starts, or restore the backup taken before');
    console.error('  the migrations (step 3.7; docs/RUNBOOK.md, restore).');
  }
  process.exit(1);
}

if (!DRY) {
  if (!ROLLBACK) {
    // Incremental upload (2026-11-06) where both ends have rsync: only
    // the changed files cross the slow link, and the server builds the
    // tarball. Otherwise the whole tarball is uploaded, as before.
    // Review OPS-13 (2026-11): the release is what git sees in this
    // checkout, never an ignored file (scripts/lib/release.ts).
    step('1. the release, from git');
    const work = mkdtempSync(join(tmpdir(), 'compass-deploy-'));
    try {
      const tarball = join(work, 'compass-alpha-deploy.tar.gz');
      try {
        const tree = releaseTree(ROOT);
        writeRelease(ROOT, tree, tarball);
        console.log(`  tree ${tree.slice(0, 12)}, ${(statSync(tarball).size / 1e6).toFixed(1)} MB`);
      } catch (err) {
        console.error('\x1b[31m✖ could not make the release with git — nothing was shipped\x1b[0m');
        console.error('  ' + String((err as Error).message ?? err));
        rmSync(work, { recursive: true, force: true });
        process.exit(1);
      }
      let shipped = false;
      if (canRsync()) {
        step('2. rsync changed files to the server, build the tarball there');
        try {
          console.log('  staging copy: ' + ssh(stageSeedScript()).trim());
          rsyncWithRetry(unpackRelease(tarball, work));
          console.log('  ' + ssh(stageTarScript()).trim());
          shipped = true;
        } catch (err) {
          console.warn('\x1b[33m⚠ incremental upload failed — uploading the whole tarball\x1b[0m');
          console.warn('  ' + String((err as Error).message ?? err).split('\n')[0]);
        }
      }
      if (!shipped) {
        step('2. scp the whole tarball to the server');
        run(`scp ${SSH_OPTS} "${tarball}" ${HOST}:${DEPLOY_TARBALL}`, { timeoutMs: LIMIT.scp });
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }

    // N9 (2026-10-30): the API had no way back — only the web bundle kept
    // a dist.prev. Keep the whole live release (code + bundle, not
    // node_modules or the server's .env files) before extracting over it.
    // `--rollback` puts it back. A failed snapshot stops here, before
    // anything on the server has changed.
    step('2.5. keep the live release for --rollback');
    try {
      console.log('  ' + ssh(snapshotScript()).trim());
    } catch (err) {
      console.error('\x1b[31m✖ could not keep the live release — aborting before extract\x1b[0m');
      console.error(String((err as Error).message ?? err));
      process.exit(1);
    }

    step('3. extract on server');
    // OPS-01: from here until the restart, the disk is not what runs.
    ssh(markIncompleteScript(releaseSha));
    try {
      // Also removes the files the live release shipped and this one does not.
      const removed = ssh(extractScript()).trim();
      if (removed) console.log('  ' + removed.replace(/\n/g, '\n  '));
    } catch (err) {
      abortAfterExtract('extract FAILED', err);
    }
  } else {
    // N9: put the release kept by the last deploy's step 2.5 back. The
    // remaining steps (deps, units, env checks, restart, smokes) are the
    // deploy's own; migrations and the web build are skipped — the
    // snapshot carries its built bundle, and migrations only go forward.
    step('R1. restore the previous release');
    try {
      console.log('  ' + ssh(describeSnapshotScript()).trim().replace(/\n/g, '\n  '));
      console.log('  ' + ssh(restoreScript()).trim());
    } catch (err) {
      console.error(`\x1b[31m✖ rollback FAILED — ${PREV_TARBALL} missing or unreadable.\x1b[0m`);
      console.error('  Nothing was restarted. If the web bundle was moved aside, the restore');
      console.error('  script moved it back.');
      console.error(String((err as Error).message ?? err));
      process.exit(1);
    }
  }

  step('3.5. pnpm install (sync workspace deps if package.json changed)');
  try {
    console.log(ssh(installScript()));
  } catch (err) {
    if (!ROLLBACK) abortAfterExtract('pnpm install FAILED', err);
    console.error('\x1b[31m✖ pnpm install FAILED — aborting before the api restart\x1b[0m');
    console.error(String((err as Error).message ?? err));
    process.exit(1);
  }

  if (!ROLLBACK) {
    // Review COREAPI-27 (2026-11-12): the worker stops at start on a
    // setting it cannot read. Asked here, before the migrations, such a
    // setting puts the previous release back with nothing restarted.
    step('3.5b. the new worker reads the server .env (read-only)');
    try {
      console.log('  ' + ssh(workerSettingsScript()).trim());
    } catch (err) {
      abortAfterExtract('the new worker cannot read the server .env', err);
    }
  }

  if (!ROLLBACK) {
    /**
     * 2026-10-21 audit CA-37: the web bundle used to be built AFTER the api
     * restart, and `vite build` empties dist/ before writing it. For the
     * length of the build the new api was serving a dist/ that was missing
     * or half-written — every page load in that window 404'd its assets or
     * fell through to JSON. Now the bundle is built beside the live one and
     * renamed into place (two same-filesystem renames, microseconds apart,
     * step 4b) BEFORE the restart, so there is no window of new api +
     * missing assets. A failed build aborts here, before anything restarts,
     * and leaves the live dist/ untouched.
     *
     * Review OPS-10 (2026-11): the build needs no database, so it runs
     * before the migrations. It used to run after them, and the old api ran
     * against the new schema for the whole build (minutes on this server).
     *
     * The previous bundle is kept as dist.prev for exactly one deploy:
     * rolling the frontend back is `mv dist dist.bad && mv dist.prev dist`
     * (see docs/RUNBOOK.md "Roll back a bad deploy").
     */
    step('3.6. build web into dist.next (the live bundle is untouched)');
    try {
      console.log(
        ssh(
          [
            'set -e',
            'set -o pipefail',
            'export PATH=$HOME/.bun/bin:$PATH',
            `cd ${APP_DIR}/apps/web`,
            'rm -rf dist.next',
            `VITE_BUILD_SHA=${JSON.stringify(releaseSha)} VITE_RELEASE_NAME=${JSON.stringify(releaseName)} pnpm exec vite build --outDir dist.next --emptyOutDir 2>&1 | tail -10`,
            'test -f dist.next/index.html',
          ].join(' && '),
        ),
      );
    } catch (err) {
      abortAfterExtract('web build FAILED', err);
    }

    step('3.7. db migrations (idempotent — drizzle skips already-applied)');
    // Review OPS-10 (2026-11): migrations only go forward, and --rollback
    // does not undo one: the way back is a dump. The runbook asked for one
    // by hand before a risky deploy; now the deploy takes it whenever there
    // is a migration to apply, instead of leaning on last night's.
    let pending: string[] = [];
    try {
      pending = pendingMigrationTags(ssh(migrateScript('--pending')));
    } catch (err) {
      abortAfterExtract('listing the pending migrations FAILED', err);
    }
    if (pending.length === 0) {
      console.log('  no migration to apply');
    } else {
      console.log(`  to apply: ${pending.join(', ')}`);
      try {
        // A oneshot: `start` returns when the backup has finished.
        ssh('sudo systemctl start compass-backup.service');
        const problem = backupProblem(ssh(backupHealthScript()), LIMIT.step / 1000);
        if (problem) throw new Error(problem);
        console.log('  ✓ backed up first');
      } catch (err) {
        if (!args.has('--allow-stale-backup')) {
          abortAfterExtract('the backup before the migrations FAILED', err);
        }
        console.log(
          `  \x1b[33m⚠ --allow-stale-backup: migrating without a new backup (${(err as Error).message})\x1b[0m`,
        );
      }
    }
    // We previously piped to `tail -20`, which masked migrate failures
    // because the pipeline exit code is tail's (always 0). A real
    // PostgresError shipped silently for several deploys, leaving prod
    // without the display_name_locked column. Now: full output, no pipe,
    // and `ssh()` throws on non-zero so we abort before the api restart.
    try {
      console.log(ssh(migrateScript()));
      appliedMigrations = pending;
    } catch (err) {
      abortAfterExtract('db migrate FAILED', err);
    }
  }

  step('4a. install/refresh systemd units (api, worker, tunnel, watchdog)');
  try {
    ssh(unitsScript());
  } catch (err) {
    if (!ROLLBACK) abortAfterExtract('installing the systemd units FAILED', err);
    console.error('\x1b[31m✖ installing the systemd units FAILED — nothing was restarted\x1b[0m');
    console.error(String((err as Error).message ?? err));
    process.exit(1);
  }

  if (!ROLLBACK) {
    step('4b. swap the new web bundle into place (dist → dist.prev, dist.next → dist)');
    try {
      // With the hashed files of the last releases, so a page opened
      // before this deploy still finds its chunks (swapWebBundleScript).
      ssh(swapWebBundleScript());
    } catch (err) {
      abortAfterExtract('swapping in the web bundle FAILED', err);
    }
  }

  step('4c. restart api + worker');
  try {
    // OPS-09: the server's clock just before the restart; the api the
    // smoke reaches must have started after it.
    restartedAt = ssh(
      `date -u +%Y-%m-%dT%H:%M:%SZ && sudo systemctl restart compass-api compass-worker && sleep 2 && sudo systemctl is-active compass-api compass-worker`,
    )
      .split('\n')[0]!
      .trim();
  } catch (err) {
    const why = String((err as Error).message ?? err).split('\n')[0];
    if (!ROLLBACK)
      await putBackAfterFailedStart(
        `api or worker did not come up after the restart: ${why}`,
        'restart',
      );
    // A rollback that does not start is not put back again. `.deploy-incomplete`
    // stays, so the next deploy does not keep this tree as its rollback.
    console.error('\x1b[31m✖ api or worker did not come up after the restart\x1b[0m');
    console.error(String((err as Error).message ?? err));
    process.exit(1);
  }
  // OPS-08: the smokes start once the api answers through the public URL.
  const ready = await waitUntilReady(BASE!);
  if (!ready.ok) {
    const problem = `${BASE}/health/ready did not answer 200 within 90 s: ${ready.last}`;
    if (!ROLLBACK) await putBackAfterFailedStart(problem, 'ready');
    console.error(`\x1b[31m✖ ${problem}\x1b[0m`);
    console.error('  The restored release was restarted. If the api is fine on the server, look');
    console.error('  at the way to it (nginx, the tunnel, the Worker).');
    process.exit(1);
  }
  console.log(`  ✓ ${BASE}/health/ready answered after ${Math.round(ready.afterMs / 1000)} s`);
  // OPS-01: the processes run the release on disk again.
  try {
    ssh(clearIncompleteScript());
  } catch (err) {
    console.log(
      `  \x1b[33m⚠ couldn't clear ${APP_DIR}/.deploy-incomplete: ${(err as Error).message}\x1b[0m`,
    );
  }

  // M1.9 (2026-05-07): is-active above only proves the process is
  // alive — it's still possible for the worker to start, fail to
  // connect to PG, log an error, and sit there with the unit "active"
  // because grammY's failure path doesn't exit. Verify the worker
  // logged its `[worker] online` banner since the restart so we
  // know it actually entered the flush loop.
  step('4d. verify worker startup banner (warn-only)');
  try {
    const journal = ssh(
      `journalctl -u compass-worker --since '60 seconds ago' --no-pager 2>&1 | tail -20`,
    );
    if (journal.includes('[worker] online')) {
      console.log('  ✓ worker logged "online" since restart');
    } else {
      console.log(
        `  \x1b[33m⚠ no "[worker] online" line in last 60s — worker may have failed to connect (DB? bot token?). Tail:\x1b[0m\n${journal}`,
      );
    }
  } catch (err) {
    console.log(`  \x1b[33m⚠ couldn't read worker journal: ${(err as Error).message}\x1b[0m`);
  }

  step('verify deployed assets');
  // The entry index.html names: the folder also holds earlier releases'.
  const newHash = ssh(
    `grep -o 'assets/index-[^"]*\\.js' ${APP_DIR}/apps/web/dist/index.html | head -1`,
  ).trim();
  console.log(`  bundle: ${newHash}`);
  try {
    const buildId = ssh(`cat ${APP_DIR}/apps/web/dist/build-id.txt`).trim();
    console.log(`  build-id: ${buildId}`);
    // A rollback brings back whichever release the snapshot holds.
    if (ROLLBACK) expectedSha = buildId;
  } catch {
    console.log(`  \x1b[33mbuild-id.txt missing — buildShaPlugin may not have run\x1b[0m`);
  }
  const liveName = ssh(`cat ${APP_DIR}/apps/web/dist/release-name.txt 2>/dev/null || true`).trim();
  console.log(`  release: ${liveName || '(no name: a release from before names)'}`);
}

// The smoke's realtime check needs the token-less probe (N1, 2026-10-30).
// A rollback to a release from before it cannot answer the probe; say
// so instead of failing the rollback on it. Checked on main.ts because
// extraction never deletes: the newer socket.ts stays on disk, unused.
let smokeEnv: NodeJS.ProcessEnv = {
  ...process.env,
  // OPS-09: the smoke checks that the public URL serves this release, from
  // an api started after the restart. It used to accept any commit, so a
  // Worker pointing at another backend passed.
  ...(expectedSha ? { COMPASS_EXPECT_SHA: expectedSha } : {}),
  ...(restartedAt ? { COMPASS_EXPECT_STARTED_AFTER: restartedAt } : {}),
};
if (ROLLBACK && !DRY) {
  const probeAware = ssh(
    `grep -q "realtime/socket" ${APP_DIR}/apps/api/src/main.ts && echo yes || echo no`,
  ).trim();
  if (probeAware !== 'yes') {
    console.log(
      '  \x1b[33m⚠ restored api predates the realtime probe — smoke cannot verify the WebSocket upgrade\x1b[0m',
    );
    smokeEnv = { ...smokeEnv, COMPASS_SMOKE_PRE_PROBE_API: '1' };
  }
}

step('6. server-side smoke');
const sm = spawnSync('bun', ['run', join(__dirname, 'smoke.ts')], {
  stdio: 'inherit',
  env: smokeEnv,
  timeout: LIMIT.smoke,
});
if (sm.status !== 0) {
  console.error(`\x1b[31m✖ server-side smoke FAILED${stoppedNote(sm, LIMIT.smoke)}\x1b[0m`);
  process.exit(1);
}

step('7. browser smoke (shallow: render check)');
const bsm = spawnSync('node', ['--experimental-strip-types', join(__dirname, 'browser-smoke.ts')], {
  stdio: 'inherit',
  timeout: LIMIT.smoke,
});
if (bsm.status !== 0) {
  console.error(`\x1b[31m✖ browser smoke FAILED${stoppedNote(bsm, LIMIT.smoke)}\x1b[0m`);
  process.exit(1);
}

step('8. browser smoke (deep: clicks, qty, submit, navigate)');
const bsd = spawnSync(
  'node',
  ['--experimental-strip-types', join(__dirname, 'browser-smoke-deep.ts')],
  { stdio: 'inherit', timeout: LIMIT.smoke },
);
if (bsd.status !== 0) {
  console.error(`\x1b[31m✖ deep browser smoke FAILED${stoppedNote(bsd, LIMIT.smoke)}\x1b[0m`);
  process.exit(1);
}

if (!ROLLBACK && !DRY && releaseName && !releaseSha.endsWith('-unverified')) {
  step('9. tag the release on GitHub');
  tagRelease(releaseName);
}

console.log(
  ROLLBACK
    ? '\n\x1b[32m✔ ROLLBACK GREEN\x1b[0m  The previous release is live and the smokes passed.'
    : '\n\x1b[32m✔ DEPLOY GREEN\x1b[0m  Both smokes passed against the live URL.',
);
