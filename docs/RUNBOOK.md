# Runbook

> Operational handbook. Day 1 of an incident is the wrong time to learn
> these. Read once when you join the team, then bookmark.

## Topology

```
Telegram
  → Cloudflare Worker app-proxy (infra/cloudflare/app-proxy): reads
    the origin's current tunnel URL from the ntfy topic that
    compass-origin-watch publishes to (infra/tunnel); KV keeps the
    newest one
  → cloudflared quick tunnel (compass-app-tunnel.service)
  → nginx on :80 (infra/nginx/compass-app.conf; it forwards /trpc/,
    /ws, /health/, /csp-report and /files/ to the api, review OPS-23)
  → api on :3000 (compass-api.service): tRPC, /ws, the web bundle
worker (compass-worker.service): the outbox; bot messages go out
  through the tg-relay Worker (infra/cloudflare/tg-relay/)
Postgres 18 and S3-compatible storage behind both (no Redis: nothing uses
one yet, review OPS-29)
```

Production runs no containers (`infra/compose/` is the local dev
stack): `scripts/deploy.ts` ships the code to
`/home/ubuntu/compass-alpha`, where bun runs it under systemd
(`infra/systemd/`). See "Roll back a bad deploy" below.

The upload is incremental where both ends have rsync: the server keeps the
last shipped source in `/home/ubuntu/compass-alpha-src/CompassAlpha`, only
changed files are sent, and the server builds the tarball from it. Deleting
that folder is safe; the next deploy seeds it again from the last tarball.
Without rsync (or on Windows) the whole tarball is uploaded with scp.

## Daily

### Health checks
`$COMPASS_BASE` is the public URL (https://compass-alpha.sphinxr.workers.dev).
- `$COMPASS_BASE/health/live` — should return `{status:"ok"}` < 100ms.
- `$COMPASS_BASE/health/ready` — one round trip to the database; 503 with `{status:"down", component:"db"}` when it fails. Projections run in the same transaction as the command, so there is no projector lag to report.
- `$COMPASS_BASE/health/version` — confirms the running commit sha.
- `$COMPASS_BASE/trpc/system.health` — `status` (`degraded` when the oldest unsent bot message is over 5 minutes old), `outboxPending`, `outboxOldestSec`, and `outboxGaveUp24h` (bot messages given up in the last day; not part of `status`).

### Log tailing
Production runs as systemd units (`compass-api`, `compass-worker`), not
docker; their stdout/stderr go to the journal.
```bash
journalctl -u compass-api -f
journalctl -u compass-worker -f
journalctl -u compass-api --since "1 hour ago" | grep '"level":50'   # pino: 50 = error
```

### Triaging client errors
- Open `/debug` in the Mini App (needs `system.logs.view`): the Server tab
  lists the organisation's latest `ops.client_logs` rows.
- From a terminal (there is no `compass logs` CLI command): query
  `ops.client_logs` with psql. It is under RLS by organisation, and rows
  sent before sign-in have no organisation, so open a transaction in the
  system context first:
  ```sql
  BEGIN; SELECT set_config('app.system_context', 'maintenance', true);
  SELECT created_at, org_id, kind, action, error_msg FROM ops.client_logs
   WHERE level = 'error' ORDER BY created_at DESC LIMIT 50;
  COMMIT;
  ```
- Retention (2026-10-21, CA-38): the worker deletes `ops.client_logs` and
  delivered `sync.outbox` rows older than 30 days, and `ops.notifications`
  older than 90 days, once an hour in batches of 5,000 (at most 40 batches
  per table per hour; the rest goes next hour). Look for
  `[worker] retention …` lines in `journalctl -u compass-worker`. Windows
  live in `apps/worker/src/retention.ts`. Undelivered outbox rows
  (`sent_at IS NULL`) are never deleted. Rows closed without delivery
  (`failed_at` set, migration 0074) are kept 90 days.
- Bot messages that were not delivered (2026-11-23): `sync.outbox.failure`
  says why: `gave_up` (retries ran out, about 4.4 hours: look at it),
  `refused` (Telegram refused it: the user blocked the bot, a wrong id),
  `undeliverable`, `disabled` (delivery is off on this server).
  `system.health` reports `outboxGaveUp24h`. A relay that refuses our
  configuration (a wrong `COMPASS_RELAY_KEY` or address) holds the rows
  and tries every 10 minutes without using up their retries, so they go
  out once it is fixed; meanwhile `system.health` is `degraded`. To look:
  ```sql
  SELECT failure, count(*), max(failed_at), min(last_error)
    FROM sync.outbox WHERE failed_at > now() - interval '7 days'
   GROUP BY failure;
  ```

## Common operations

### Grant super_admin to a new user
1. User opens the Mini App → lands on the NoAccess screen → copies their Telegram id.
2. Operator: `pnpm compass user grant <tgUserId> --role super_admin --org default --new-user`.
   Opening the app does not create an account; `--new-user` does. Without it an
   id that has no account is refused, which catches a mistyped id.
3. User reloads the Mini App.

### Which release is live

`/health/version` answers `commit` (the build's sha) and `release`, the
name people read in Settings → About: the Tashkent day of the deploy and
its number that day, e.g. `2026.12.08-1`. Each green deploy tags its
commit `v<release>` on GitHub, so `git show v2026.12.08-1` finds the code.
Releases from before 2026-12-08 have no name (`release: null`); the stable
one of 2026-11-26 is tagged `v2026.11.26-1` by hand.

### Roll back a bad deploy
Production is not image-based: `scripts/deploy.ts` ships what git sees
in the local checkout, extracts it over `/home/ubuntu/compass-alpha` (in
place; then it removes the files the previous release shipped and this
one does not, see below), runs `pnpm install --frozen-lockfile`, builds the
web bundle into `apps/web/dist.next`, runs
`pnpm --filter @compass/db migrate`, refreshes the systemd units, renames
the bundle into place (`dist` → `dist.prev`, `dist.next` → `dist`; the
new `dist/assets` also keeps the hashed files of the last two releases,
so a page opened before the deploy still finds its chunks), and
only then restarts `compass-api` and `compass-worker` (2026-10-21, CA-37:
the build used to run after the restart, leaving the new api serving a
missing/half-written `dist`). A failed web build aborts the deploy before
the restart and leaves the live `dist` untouched.

Since 2026-11-09 (review OPS-01/OPS-02):
- The read-only checks of the server's `.env` files and database role run
  before anything is uploaded.
- A deploy refuses to start when the nightly backup looks broken: the
  timer is stopped, the last run failed, or the newest dump is more than
  26 hours old. `--allow-stale-backup` overrides; `--rollback` skips it.
- If any step between the extract and the restart fails (extract,
  install, worker settings, web build, migrate, units, bundle swap), the
  deploy puts the release kept in step 2.5 back, with its own dependencies
  and units, and restarts nothing. The disk then matches what runs again.
  Migrations that already ran stay applied.
- Right after the install (review COREAPI-27, 2026-11-12), the new
  release's worker reads the server's `.env` with its own rules
  (`apps/worker/src/config.ts`). The worker refuses to start on a setting
  it cannot read, so such a setting stops the deploy there, before the
  migrations; the step prints the names of the wrong settings, never
  their values.
- From the extract until a successful restart,
  `/home/ubuntu/compass-alpha/.deploy-incomplete` names the release. If it
  is still there (the undo failed too, or the api did not come up), the
  next deploy keeps the older snapshot instead of that tree, and
  `--rollback` removes the file.

Since 2026-11-12 (review OPS-01; that day a release whose api did not
start stayed live for six and a half hours):
- If the api does not answer `$COMPASS_BASE/health/ready` after the
  restart (or `systemctl` says it did not come up), the deploy asks it on
  the server itself, three times two seconds apart (`curl` to
  `/health/ready` on the `PORT` and `HOST` of the server `.env`). Unless
  all three answers are 200, the release is at fault: the deploy puts the
  release kept in step 2.5 back, installs its dependencies, refreshes the
  units, restarts api and worker, waits for `/health/ready` and ends with
  `DEPLOY FAILED — the previous release is live again`. It does not run
  the smokes against it (run `scripts/smoke.ts`), and migrations the
  failed release applied stay applied. When all three are 200, nothing is
  put back: the way to the api (nginx, the tunnel, the Worker) is at
  fault, or, when `systemctl` was the complaint, compass-worker or an api
  start systemd retried (the deploy names `--rollback` for that case).
  Nor is anything put back when the deploy cannot ask (ssh fails, no
  `curl` on the server); it says so and names `--rollback`.
- The extract keeps the list of files the release shipped in
  `/home/ubuntu/compass-alpha/.release-files`. The next extract removes
  the files on the old list that are not on the new one (and folders left
  empty), and putting a release back removes the files only the release
  put aside shipped. Files a release never shipped (`.env`,
  `node_modules`, the built bundle, anything made on the server) are
  never on a list. The first deploy after this change has no list to
  compare with and removes nothing.

Since 2026-11 (review OPS-03/OPS-04), a server check that cannot run
stops the deploy, the same as one that fails. Before, it printed a
warning and the deploy went on (the `.env` check even passed outright).

- The run-in-progress check: `--allow-active-run` skips it.
- The backup check: `--allow-stale-backup`.
- The `.env` check: no override; fix the server.
- The database role check, which now refuses a superuser as well as
  BYPASSRLS: `--skip-rls-check`.
- The toolchain check (review OPS-21, 2026-11-10): the bun the units
  start (`/home/ubuntu/.bun/bin/bun`) must be `.bun-version`, and the
  pnpm and node on the deploy's PATH must be `packageManager` and meet
  `engines.node`: `--allow-toolchain-drift`. A rollback only warns.

Since 2026-11 (review OPS-05/OPS-06), `COMPASS_BASE` must be set before a
deploy starts, and the provenance gates also refuse unless:

- HEAD is the tip of origin/main as fetched now. A checkout that had not
  pulled used to ship an older main over the live one.
- CI passed for that commit: the three jobs in `.github/workflows/ci.yml`.
  The deploy reads them with `gh`, so install it and run `gh auth login`
  on the deploy machine.
- The live release (`/health/version`) is HEAD or in its history. A
  release deployed with `--force` is not compared.

`--force` overrides these too, and marks the release `-unverified`.

Since 2026-11 (review OPS-07/OPS-08/OPS-09):

- Every step has a time limit: 20 minutes (the unit tests, a step on the
  server), 30 for one rsync attempt, 60 for the scp of the whole
  tarball, 10 for each smoke. ssh gives up on a connection that has not
  answered for two minutes. A step that runs over fails like any other
  failure. Before, a connection that died quietly hung the deploy.
- On the server, a step ends after 18.5 minutes, with everything it
  started, and steps run one at a time
  (`/home/ubuntu/.compass-deploy.lock`). After a lost connection, the
  undo waits for a step that is still running instead of working beside
  it.
- Step 0.4 starts the browser the smokes use, before anything is
  shipped, and refuses when it cannot. `--rollback` only warns.
- After the restart, the deploy waits up to 90 seconds for
  `$COMPASS_BASE/health/ready` to answer 200 before the smokes start. If
  it never does, the deploy stops there (and, since 2026-11-12, puts the
  previous release back when the api does not answer on the server
  either; see above).
- The server smoke checks that `/health/version` names the release just
  deployed (after `--rollback`, the restored one), from an api started
  after the restart. Any commit used to pass, so a Worker or tunnel
  pointing at another backend went unnoticed.
- The realtime probe gets three tries. A pass that needed more says so.

Since 2026-11 (review OPS-10/OPS-12):

- When the release has a migration to apply, the deploy runs
  `compass-backup.service` first and stops, putting the previous release
  back, if the backup fails. `--allow-stale-backup` migrates without it.
  `pnpm --filter @compass/db migrate --pending` lists what a run would
  apply and changes nothing.
- The web bundle is built into `dist.next` before the migrations and
  swapped in just before the restart. The old api used to run against
  the new schema for the whole build.
- A migration waits at most 3 s for a table lock (review DB-08), so the
  live app never waits longer behind it. The step is tried again after
  2, 5, 10 and 20 s (`↻` lines in the output); each try rolls back
  whole. If every try fails, the deploy stops: look for the long
  transaction in `pg_stat_activity` (`state = 'idle in transaction'`,
  an old `xact_start`, a running `pg_dump`) and deploy again once it
  ends.
- `compass-backup.timer` no longer has `Requires=compass-backup.service`.
  Starting the timer (install, boot) no longer starts a backup, so
  `INSTALL_SKIP_FIRST_RUN=1` works, and stopping a stuck backup no longer
  stops the timer. The deploy's `daemon-reload` applies it.

Since 2026-11 (review OPS-13), a release is what git sees in the local
checkout: tracked files with their local changes, and new files that
`.gitignore` does not hide (`scripts/lib/release.ts`). An ignored file
never ships, and neither does any `.env`, `*.pem`, `*.key`, `*.crt`,
`.claude/` or `.worktrees/`, even if tracked. It used to be the working
tree minus a hand-kept list, which let ignored files through (nested
`node_modules`, `.turbo` caches, test reports) and required the checkout
to be named `CompassAlpha`. Text files ship with LF line endings, whatever
the machine's `core.autocrlf`.

**Frontend-only rollback** (the bad deploy is a UI bug; api is fine): the
previous bundle is kept as `apps/web/dist.prev` for exactly one deploy.
No restart is needed — nginx serves `dist` from disk on every request
(`infra/nginx/compass-app.conf`; the api's own copy, `http/webApp.ts`, is
what answers without nginx) and `/health/version` reads
`dist/build-id.txt`, so clients get the
reload prompt back to the old build:
```bash
cd /home/ubuntu/compass-alpha/apps/web
mv dist dist.bad && mv dist.prev dist   # swap back
# later: rm -rf dist.bad
```
Only valid while the api is compatible with the old bundle (no tRPC
contract change in between); the next deploy overwrites `dist.prev`.

**Full rollback (api + worker + web)** — N9, 2026-10-30. Every deploy
keeps the release that was live before it as
`/home/ubuntu/compass-alpha.prev.tar.gz` (code and built web bundle;
not `node_modules`, not the server's `.env` files) before extracting
anything. To go back to it, from the deploy machine:
```bash
bun run scripts/deploy.ts --rollback --dry   # which release would come back (read-only)
bun run scripts/deploy.ts --rollback         # put it back, restart, verify
```
`--rollback` ships nothing from your checkout (no provenance gates, no
unit tests), but keeps the in-flight-run pre-flight (`--allow-active-run`
overrides it). It restores the tree (the web bundle wholesale), runs
`pnpm install --frozen-lockfile` against the restored lockfile, refreshes
the systemd units, re-runs the `.env` / BYPASSRLS checks, restarts
`compass-api` + `compass-worker` and runs the same smokes as a deploy;
it ends with `ROLLBACK GREEN`. It does not run migrations and does not
rebuild the bundle (the snapshot carries the built one).
- Only one release is kept: the next deploy replaces the snapshot with
  whatever is live at that moment. Rolling back twice in a row restores
  the same release twice.
- The very first deploy made with this script snapshots the release the
  old script left behind, so a rollback is available from that deploy on.
  If that older api predates the realtime probe, the smoke says so and
  checks only that `/ws` answers, instead of failing.
- Files that only the newer release shipped are removed (from its
  `.release-files` list). A release extracted before that list existed
  leaves its files on disk; they are harmless unless something imports
  them, and a workspace package of its own is removed before the install.
- Migrations only move forward: rolling back does NOT undo a migration
  the bad deploy applied. If old code cannot run against the newer
  schema, restore the dump the deploy took before migrating (see
  "Restore from a dump" below) and accept losing writes made since that
  dump.
- By hand, without the deploy machine (then restart and check yourself):
  ```bash
  cd /home/ubuntu/compass-alpha
  tar -tzf ../compass-alpha.prev.tar.gz >/dev/null      # readable?
  mv apps/web/dist apps/web/dist.bad && tar -xzf ../compass-alpha.prev.tar.gz -C .
  pnpm install --frozen-lockfile && sudo systemctl restart compass-api compass-worker
  ```

**Redeploying an older commit** is still possible:
```bash
git checkout <last-good-sha>            # detached HEAD
bun run scripts/deploy.ts --force       # --force: not the tip of main
git checkout main
```
- `--force` skips the provenance gates and marks the release sha
  `-unverified` in `/health/version`; add `--allow-active-run` only if you
  accept forcing a reload on clients in a live run.

### Deploy host key (N9)
`scripts/deploy.ts` connects with `StrictHostKeyChecking=yes` against the
keys pinned in `infra/deploy/known_hosts` (taken with `ssh-keyscan` on
2026-10-30 and identical to the keys the deploy Mac had already
accepted). The host names in that file are hashed, so the public repo
does not name the server; `ssh-keygen -F <host> -f
infra/deploy/known_hosts` finds them. A host that is not in that file,
or presents another key, is refused. If the server is rebuilt or moves:
read the new key fingerprints from the provider console, compare them
with `ssh-keyscan <host> | ssh-keygen -lf -`, and only then replace the
lines in the file with `ssh-keyscan -H <host>` (hashed), or point
`COMPASS_DEPLOY_KNOWN_HOSTS` at another file.

### Production switches in the server `.env` (OPS-22)
The units set `NODE_ENV=production`, but systemd applies the server
`.env` (`EnvironmentFile=`) over the units' `Environment=` lines. An
`.env` copied from `.env.example` therefore ran production as a
development box: `NODE_ENV=development` and
`COMPASS_RELEASE_CHANNEL=development` switched off every guard that holds
only in production (the bulk purge switch below, the dev login). Step
0.75 of the deploy reads those two keys from the server `.env` and
refuses to deploy unless each is either left out or set to `production`.
No flag skips it: edit `/home/ubuntu/compass-alpha/.env`, then deploy.

### Workspace-wide purges are off on production (D1/D5)
`admin.purgeAllTestData` (清空整个工作区) and `admin.purgeByDate`
(重置指定日期) refuse with `bulkPurgeDisabledInProduction` when the api
runs with `NODE_ENV=production` or `COMPASS_RELEASE_CHANNEL=production`.
Deleting a single order or market run on the maintenance page is not
affected. `packages/db/src/purge-fake-data.ts --apply` refuses on the same
signals and also on any host where `compass-api.service` is installed.
For a deliberate maintenance window, take a backup first, then set
`COMPASS_ALLOW_BULK_PURGE=true` in the server `.env` and restart the api
(or prefix the script command with it); remove it again afterwards.

### Sign the origin rendezvous (CA-12)
The app-proxy Worker (`infra/cloudflare/app-proxy/`) learns the current
quick-tunnel hostname from an ntfy topic. Anyone who knows the topic name
can post to it, so since 2026-10-21 the messages can be HMAC-signed. Both
halves are backward compatible — an unsigned Worker accepts signed
messages and an unsigned server keeps working with a Worker that has no
secret — but a Worker WITH the secret ignores unsigned messages, so do the
server first:
```bash
# 1. generate a key (on your machine; do not commit or paste it anywhere)
openssl rand -hex 32
# 2. server: store it next to the topic file, readable only by ubuntu
install -m 600 /dev/null /home/ubuntu/.config/compass-origin.key
printf '%s\n' '<key>' > /home/ubuntu/.config/compass-origin.key
sudo systemctl start compass-origin-watch.service   # republishes at once, signed
journalctl -u compass-origin-watch -n 5             # "published … (signed)"
# 3. Worker: same key as a secret (wrangler prompts for the value)
cd infra/cloudflare/app-proxy && wrangler secret put ORIGIN_SIGNING_KEY
```
The watchdog republishes every 6 h; the Worker rejects signed messages
older than 6 h 30 min or more than 5 minutes in the future, and any
message older than the newest one it already accepted (KV `signedTs`).
After a Worker restart it serves the last accepted origin from KV `url`
until a fresh message arrives. If the app goes
unreachable after step 3, check the server clock and that both sides hold
the same key; `wrangler secret delete ORIGIN_SIGNING_KEY` reverts the
Worker to unsigned mode. Rotating: write the new key on the server, run
the service, then `wrangler secret put` the new key.

### Replay a projection
If a projector bug corrupted `read_model.order_sessions_v`:
```bash
cd /home/ubuntu/compass-alpha
set -a && . ./.env && set +a
pnpm --filter @compass/api reproject --type=order   # or --type=run, or omit for all
```
`apps/api/scripts/reproject.ts` truncates the read model tables and replays
`domain.events` in one transaction (asks for confirmation; `--yes` skips it).
It opens its pool in the `maintenance` system context, so it works under the
fail-closed RLS policies with the normal app role. Idempotent. (`compass
project rebuild` is not implemented; it only points here.)

### Add a new built-in permission
1. Add to `packages/db/src/seed-data.ts` `PERMISSIONS`.
2. Add to relevant role's permissions list. New organisations get it from
   `provisionOrganization`.
3. Existing organisations: write a numbered migration that inserts the key
   into `auth.permissions` and grants it to the built-in roles that should
   hold it, `ON CONFLICT DO NOTHING`, never removing anything. Copy 0048 /
   0054 / 0059. Deploys run `migrate`, not `seed`. Never run `pnpm db:seed`
   on a server: it is the local-development seed and refuses to run in
   production. It would write demo stores and products into a real tenant
   and give back keys an admin had removed.
4. Wire the check in the relevant tRPC router via `permissionProcedure('your.new.key')`.
5. Update `docs/PERMISSION_MATRIX.md`.

### Investigate a CONFLICT on `order.adjustItem`
The likely cause is two writers racing on the same `(streamId, seq)`. The retry path is
client-side: tRPC error → optimistic local replay → refetch + re-apply. If you see
sustained CONFLICT in logs:
1. Check `domain.events` for the affected `streamId` — look at `actorId` distribution.
2. If the same actor is colliding with itself, the FE has duplicate inflight mutations
   (likely a missing useMutation key). File against the FE.
3. If two different actors are racing, that's expected concurrent editing — verify the
   read model shows the last writer's version. Projections are written in the
   command's own transaction, so it cannot lag behind the log; a read model that
   disagrees with `domain.events` is a projector bug (rebuild:
   `apps/api/scripts/reproject.ts`).

## Incident response

### Postgres at 100% CPU
1. `SELECT * FROM pg_stat_activity WHERE state = 'active' ORDER BY query_start;`
2. Find the offender query; cancel with `pg_cancel_backend(pid)`.
3. `EXPLAIN ANALYZE` it; check if the index it should use is still there.
4. If a missing index, add a migration; never `CREATE INDEX` ad-hoc on prod (no audit trail).

### `system.health` says `degraded` (bot messages not going out)
`outboxOldestSec` over 300: the worker is not delivering.
- Worker process probably crashed. `systemctl status compass-worker`.
- Restart: `sudo systemctl restart compass-worker`.
- Investigate: `journalctl -u compass-worker --since "1 hour ago" --no-pager`.

### Cross-tenant data appears in a query
This is an RLS regression. Critical.
1. Tell the owner at once; there is no on-call rota.
2. Confirm the offending route ran with `app.current_org_id` set: check
   `domain.policy_decisions` for the user's recent decisions; cross-reference with
   `domain.events.org_id`.
3. If RLS was bypassed, the API's `withOrg()` helper is the only place that should
   set the GUC. Check `apps/api/src/trpc/context.ts` — any new helper code that ran
   without the helper is the suspect.
4. Add the regression test to the RLS suites in `apps/api/src/__tests__/`
   (`rls-isolation.test.ts`, `rls-records.test.ts`, `rls-catalog.test.ts`,
   `rls-attendance.test.ts`).

## Backups

Implemented in `infra/backup/`. Nightly `pg_dump -Fc` to disk, 14-day retention,
optional off-site upload to any S3-compatible bucket.

- **Schedule**: 03:30 UTC daily (08:30 Asia/Tashkent — well after morning rush,
  well before lunch). systemd timer `compass-backup.timer`.
- **Format**: pg_dump custom (`-Fc`) — fast parallel restore, internally
  compressed.
- **Local path**: `/home/ubuntu/compass-backups/compass-YYYY-MM-DD-HHMMSS.dump`
- **Verification**: every dump is checked for size > 1 KiB and `pg_restore --list`
  parses cleanly. Failures fail the systemd unit (visible in
  `systemctl status compass-backup.service`).
- **Retention**: local dumps older than 14 days are deleted. Disk: 30 GB free,
  dumps are ~MB-scale.
- **Off-site**: set `BACKUP_S3_BUCKET`, `BACKUP_S3_PREFIX`, and
  `BACKUP_S3_ENDPOINT` in `.env` ("Set up the off-site copy" below). Works with
  any S3-compatible storage via the `aws` CLI. Once a bucket is set, a failed
  upload or a missing `aws` CLI fails the unit (exit 1, `[backup] ERROR: …` in
  the journal); the local dump is kept. Until a bucket is set every run says
  `[backup] no off-site copy`: the dumps are then on the database's own disk,
  and are lost with it.
- **Failures** print one `[backup] FAILED (exit N) at line L: <command>` or
  `[backup] ERROR: …` line and exit non-zero, so the unit shows `failed`.
  A deploy refuses to start while that is so, or while the timer is
  stopped or the newest dump is over 26 hours old (`--allow-stale-backup`
  overrides), so a broken backup is noticed at the next deploy at the
  latest.
- **Alerts**: a failed run starts `compass-alert@compass-backup.service`
  (`OnFailure=`), which writes to the Telegram chat in
  `ALERT_TELEGRAM_CHAT_ID` ("Alerts" below). A night with no run at all
  (the timer stopped, the server off) is what `BACKUP_HEARTBEAT_URL` is
  for: the script calls it after each run that worked, off-site copy
  included, and the service behind it reports a call that did not come.
  Both do nothing until they are set.
- **Recovery target (M1.1)**: ≤ 24 h RPO, ≤ 1 h RTO. WAL streaming + sub-15-min
  RPO is on the M2 backlog.

### One-time install (server)
```bash
# After first deploy that ships infra/backup/
sudo bash /home/ubuntu/compass-alpha/infra/backup/install.sh
# Skips the immediate first run if you don't want it:
INSTALL_SKIP_FIRST_RUN=1 sudo bash …/install.sh
```
The installer is idempotent — re-run any time to pick up unit changes. It
also gives the backup role (the user in `BACKUP_DATABASE_URL`) SELECT on
every table and sequence, and on those later migrations create
(`infra/backup/grant-backup-role.sql`, default privileges for the user in
`DATABASE_URL_DIRECT`). Re-run it after a migration adds a schema.

### Verify it's running
```bash
systemctl list-timers compass-backup.timer
journalctl -u compass-backup.service -n 50 --no-pager
ls -lh /home/ubuntu/compass-backups/
```

### Trigger an immediate backup
```bash
sudo systemctl start compass-backup.service   # oneshot — returns when done
journalctl -u compass-backup.service -n 50 --no-pager
```

### Set up the off-site copy
Once, on the server. The storage and its key are the owner's to choose;
any S3-compatible bucket works. Give the key write access to that one
bucket only, and keep the key out of the repository and out of chat.

1. Install the `aws` CLI (`aws --version` must answer for the `ubuntu`
   user; the unit's PATH is `/usr/local/bin:/usr/bin:/bin`).
2. Put the key where the CLI reads it for that user:
   `/home/ubuntu/.aws/credentials`, mode 600, with `aws_access_key_id`
   and `aws_secret_access_key` under `[default]`.
3. In the server's `.env`: `BACKUP_S3_BUCKET` (the bucket's name),
   `BACKUP_S3_ENDPOINT` (the storage's URL; leave empty for AWS itself),
   and `BACKUP_S3_PREFIX` if the dumps should not sit under
   `compass-backups/`.
4. Run one backup and read the journal ("Trigger an immediate backup"):
   it must say `[backup] uploaded`. Then list the bucket and see the file.
5. Set a lifecycle rule on the bucket (for example, delete after 90
   days). The script removes old dumps from the server's disk only.

The api and the worker do not read these settings; no restart is needed.

### Alerts
What tells the owner, and what does not yet:

| What breaks | Who notices | Needs |
|---|---|---|
| A backup run fails (dump, check or upload) | `OnFailure=` → `infra/alert/compass-alert.sh` → Telegram | `ALERT_TELEGRAM_CHAT_ID` |
| No backup ran at all | the heartbeat service, when its nightly call is missing | `BACKUP_HEARTBEAT_URL` |
| The app does not answer from outside | `.github/workflows/probe.yml`, every 15 minutes | the repository variable `PROBE_BASE_URL`; for Telegram also the secrets `ALERT_TELEGRAM_BOT_TOKEN` and `ALERT_TELEGRAM_CHAT_ID` |
| The worker stops while the api answers | nobody yet (`system.health` shows a growing `outboxOldestSec`) | |

- `ALERT_TELEGRAM_CHAT_ID` is a numeric chat id: a person who has started
  the bot, or a group the bot is in (a group's id starts with `-`). The
  message goes through the relay when `TG_RELAY_URL` and
  `COMPASS_RELAY_KEY` are set, otherwise straight to the Bot API with
  `TELEGRAM_BOT_TOKEN`. It does not depend on `BOT_DELIVERY_ENABLED`.
- The alert unit (`compass-alert@.service`) is installed by every deploy.
- The probe asks `/health/ready` three times, 20 seconds apart, and
  writes to the chat only when the answer changes (down, and up again). A
  run that finds the app down fails, so GitHub's own notice of a failed
  workflow reaches the repository's owner even without the secrets.
  GitHub starts scheduled runs late under load and stops them in a
  repository without activity for 60 days: it is a floor, not a pager.
- The heartbeat is one GET to the URL after each run that worked. A call
  that cannot be made is a `[backup] WARNING` line, not a failed backup.

Check them after setting them, and again after any change to the bot or
the relay:
```bash
# 1. The chat: this must arrive.
bash /home/ubuntu/compass-alpha/infra/alert/compass-alert.sh "test from the server"
# 2. What a failed backup starts: the message must name compass-backup.service.
sudo systemctl start 'compass-alert@compass-backup.service'
journalctl -u 'compass-alert@compass-backup.service' -n 5 --no-pager
# 3. The probe: Actions → probe → Run workflow, with PROBE_BASE_URL set.
```
To see the whole chain once, make one run fail on purpose. Not on a day
with a deploy: a failed backup unit stops deploys until the next good
run, which the last line below is.
```bash
sudo mkdir -p /run/systemd/system/compass-backup.service.d
printf '[Service]\nEnvironment=BACKUP_DIR=/proc/nowhere\n' |
  sudo tee /run/systemd/system/compass-backup.service.d/failtest.conf
sudo systemctl daemon-reload
sudo systemctl start compass-backup.service   # fails; the message must arrive
sudo rm /run/systemd/system/compass-backup.service.d/failtest.conf
sudo systemctl daemon-reload
sudo systemctl start compass-backup.service   # a good run again
```

### Each month: restore a real backup
A backup nobody has restored is a hope. CI restores a made-up database
on every change (`infra/backup/drill.sh`); this is the same check on
the real one, from the off-site copy, on a machine that is not the
server.

1. Fetch the newest dump from the bucket (not from the server's disk:
   the point is that the off-site copy alone is enough).
2. On a machine with PostgreSQL 18 client tools and a local server:
   ```bash
   createdb -O compass compass_restore_check
   RESTORE_DATABASE_URL='postgresql://compass:…@localhost/compass_restore_check' \
     ENV_FILE=/dev/null bash infra/backup/restore.sh --yes <the dump>
   ```
   Where only a superuser can connect, add `RESTORE_OWNER=compass`.
3. Compare with production, read-only: the newest `domain.events` row,
   the number of orders and runs, the last daily close. They may differ
   by what was written after the dump, and by nothing else.
4. `dropdb compass_restore_check`, delete the downloaded dump (it holds
   every customer's data), and add a line here.

| Date | Dump (UTC) | Restored in | Checked | By |
|---|---|---|---|---|
| | | | | |

### Restore from a dump
`restore.sh` restores into a NEW, empty database, never over the live
one (review OPS-11, 2026-11-10). Restoring over the live database
failed whenever the role did not own every object it had to drop, or
the database held something newer than the dump, and left nothing to
go back to. Now the live database stays as it is until the restored one
has been checked, and the swap can be undone. CI rehearses every step
below on each change (`infra/backup/drill.sh`, job `restore-drill`);
its dump restores in about a second.

1. Make the new database, owned by the role the migrations run as: the
   user in `DATABASE_URL_DIRECT`, or in `DATABASE_URL` without it
   (`compass` below).
   ```bash
   sudo -u postgres createdb -O compass compass_restored
   ```
2. Restore into it as that role: the restored tables belong to the role
   that restores them, and the next migration must own them. Where only
   a superuser can connect, name that role in `RESTORE_OWNER`; without
   it the script refuses a superuser. It also refuses a database that
   is not empty, uses `--single-transaction` (a failure leaves the
   database empty), and gives the backup role its SELECT again.
   ```bash
   cd /home/ubuntu/compass-alpha
   RESTORE_DATABASE_URL='postgresql://compass:…@localhost/compass_restored' \
     bash infra/backup/restore.sh        # lists the dumps; or name one
   ```
3. Check it before anything else changes: the newest rows you expect to
   find, such as the last run and the last daily close.
4. Swap the names. The api and the worker hold connections to the live
   database, so stop them first. The old database is kept.
   ```bash
   sudo systemctl stop compass-api compass-worker
   sudo -u postgres psql -c 'ALTER DATABASE compass RENAME TO compass_before_restore' \
     -c 'ALTER DATABASE compass_restored RENAME TO compass'
   ```
5. Migrate (an older dump may lack the release's newest migrations),
   start, and run the server smoke from your machine:
   ```bash
   cd /home/ubuntu/compass-alpha && pnpm --filter @compass/db migrate
   sudo systemctl start compass-api compass-worker
   COMPASS_BASE=https://compass-alpha.sphinxr.workers.dev bun run scripts/smoke.ts
   ```
   If the api connects as a role other than the owner (restore.sh warns
   when it does), give it its grants again first: a dump carries none
   (`--no-privileges`).
6. Once all is well: `sudo -u postgres dropdb compass_before_restore`.
   Until then, to undo: stop, swap the names back, start.

On a new server a dump brings no roles. Create them first, with the
passwords from the old `.env`: `compass` (LOGIN, NOSUPERUSER,
NOBYPASSRLS) and `compass_backup` (LOGIN, BYPASSRLS); then the steps
above with the database name from `.env`, and `install.sh` for the
nightly timer.
