# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

CompassAlpha is a multi-store procurement system shipped as a Telegram Mini App, in production with paying customers. It runs on one server behind a Cloudflare Worker (https://compass-alpha.sphinxr.workers.dev). The Fine app (Flutter, separate repo `../Fine`) calls the same API and database.

Read `README.md` (setup, layout), `CONTRIBUTING.md` (the end-to-end feature recipe and conventions) and `ARCHITECTURE.md` before larger changes. `docs/RUNBOOK.md` covers deploy, rollback, backups and the production switches. This file only adds what those don't make obvious.

## Commands

Bun 1.4.4 (`.bun-version`), pnpm 12.16 (`packageManager`), Node 26 LTS, PostgreSQL 18. Production, CI and dev run the same versions; bump them together. Dev compose maps Postgres to 5433. No code uses Redis or OpenTelemetry yet (M2). pnpm 12 blocks dependency build scripts unless listed under `allowBuilds` in `pnpm-workspace.yaml`.

```bash
pnpm type-check                      # tsc in every package (CI)
pnpm lint                            # eslint (CI); e.g. no-case-declarations fails the build
bun run scripts/check-untranslated.ts

# Unit tests, exactly as CI runs them (PG-gated tests skip themselves):
SKIP_PG_TESTS=1 bun test packages/domain packages/contracts packages/db packages/i18n packages/ui apps/api apps/worker apps/web/src scripts
bun test packages/domain/src/run/state.test.ts          # one file
bun test packages/i18n -t "catalog lint"                 # by test name
pnpm test:pages                                          # page tests of the new interface (happy-dom), a run of their own (CI)

# PG integration tests: migrate a throwaway DB first, then point DATABASE_URL at it.
DATABASE_URL=postgres://…/compass_test_x DATABASE_URL_DIRECT=postgres://…/compass_test_x pnpm --filter @compass/db migrate
DATABASE_URL=postgres://…/compass_test_x JWT_SECRET=<≥32 chars> JWT_REFRESH_SECRET=<≥32 chars> TELEGRAM_BOT_TOKEN=ci-stub:bot bun test apps/api
```

- `packages/db` migrate reads `DATABASE_URL_DIRECT` (from `.env`) before `DATABASE_URL`. Always set both explicitly to the database you mean; a copied `.env` once pointed migrations at the shared dev DB. Every run prints its target first (database, server, role) and refuses when the two variables name different databases (`MIGRATE_ALLOW_SPLIT_TARGET=1` lifts that for one run).
- CI runs the integration tests as a non-owner, non-BYPASSRLS role (`compass_ci_app`). Run as a superuser or BYPASSRLS role (the dev database's owner is one), the tests that need row-level security skip themselves and print why; in CI such a role is an error.
- A test run (`bun test` sets `NODE_ENV=test`) uses only a database with `test` or `e2e` as a word of its name (`compass_test_x`, `compass_e2e`; not `latest`); for any other, `getDb` hands out a handle that throws on every query. Bun loads the root `.env` (the dev database) by itself, so a run that forgot `SKIP_PG_TESTS=1` used to write its fixtures there. `ALLOW_ANY_TEST_DB=1` lifts the rule for one run.
- Workspace packages are linked through `node_modules`. If a package gains a dependency on another workspace package (e.g. `@compass/domain` → `@compass/contracts`), a checkout or worktree that was not reinstalled needs the link (`packages/domain/node_modules/@compass/contracts → ../../../contracts`) or local tsc and the deploy's unit-test gate fail.

### Running the web app locally

`apps/web` needs both `VITE_API_URL=http://localhost:<api>` and `VITE_WS_URL=ws://localhost:<api>/ws`; without the second the page connects to vite's own `/ws` and never receives realtime pushes. Several vite servers started from the same `apps/web` at once must each get their own `cacheDir`, or they overwrite `node_modules/.vite` and pages white-screen with two copies of React. `VITE_ENABLE_MAINTENANCE=1` shows the maintenance page.

## Architecture in brief

- **Event sourced.** `packages/domain` holds pure aggregates: `events.ts` (payloads are public contracts: only optional fields every reader tolerates when absent, anything else is a new event type; `docs/EVENT_CATALOG.md`), `state.ts` (`apply`), `commands.ts` (`decide`). The API appends to `domain.events` and projects into `read_model.*` in the same transaction (`packages/streams`: the event store, the order projector and the run claim, shared with the worker; `apps/api/src/services/runProjection.ts`: the rest of a run). The worker's own events (an idle claim released, an orphaned session repaired) are decided by the domain's system commands (`decideSystem`, `decideRunSystem`) and written with the same projectors. The web reads the read models through tRPC.
- **Event store is append-only in the database.** A trigger refuses UPDATE/DELETE/TRUNCATE on `domain.events`. Paths that must delete events (maintenance purges, `purge-fake-data.ts`) call `allowEventPurge(tx)` first, which is transaction-local.
- **Multi-tenancy is enforced by RLS** (FORCE RLS). API code runs inside `ctx.withOrg(...)`. Worker/maintenance code uses a system context; `app_is_system()` accepts only the `SystemReason` values (`auth`, `worker`, `health`, `maintenance`, `telemetry`). For read-only psql checks: `select set_config('app.system_context','maintenance',false);`.
- **Realtime.** `hub.publish` defers messages until the transaction commits (nothing is sent on rollback). The worker announces its own changes with `pg_notify('compass_realtime', …)`, relayed by the API (`apps/api/src/realtime/dbRelay.ts`). `/ws?probe=1` is a token-less probe used by the deploy smoke.
- **Writes from the web.** Mutations go through an IndexedDB outbox (`apps/web/src/lib/outbox/`; pages use `hooks/useOfflineQueue.ts`) and replay on reconnect with idempotency keys. Procedures that accept a key are listed once, in `IDEMPOTENT_ROUTES` (`packages/contracts/src/idempotency.ts`): the web client sends a key for exactly those, and an API test fails if the routers declare `idempotentMutation` on any other set. A queued write is deleted only when the server refuses it (a business rule) or the person discards it: a server that says "later" (rate limit, time-out, a gateway 5xx) is waited for, and a write that keeps failing is held (kept, out of the line, shown with Retry and Discard); the rules are in `lib/outbox/replayLoop.ts`. The replay is loaded after start, not in the startup chunk. Read queries are persisted per user/org for offline start and survive a deploy (`apps/web/src/lib/queryPersist.ts`): bump `OFFLINE_COPY_VERSION` there when the answer of a persisted query changes shape so that a page could not be drawn from an older copy; `public/sw.js` serves the shell offline in production builds.
- **Optimistic concurrency.** Commands carry `expectedSeq` from the screen; the server refuses a stale one (`staleSeq`).
- **Money.** One rule for every total: each line `qty × price` rounded half-up to cents, totals added in integer cents (`packages/contracts/src/money.ts`; the SQL side is `runMoneyLinesSql` in `apps/api/src/services/runMoney.ts`). Prices have ≤ 2 decimals, quantities ≤ 3. Do not sum floats in new code.
- **Prices are permissioned.** A reader sees amounts for a store only with effective `prices.view` there (roles + allow/deny overrides); the server nulls money fields otherwise. New endpoints that return money must follow this.
- **Which day it is at a store.** `businessDate(now, zone, startsAt)` in `packages/contracts/src/businessDate.ts`, shared by the API (`storeToday`, `loadStoreToday` in `apps/api/src/services/timeZone.ts`) and the web (`pages/order/orderDate.ts`): the date in the store's zone (the organisation's when it has none), and the day before until `inventory.stores.business_day_starts_at` (default 00:00, which is the calendar day). Orders, the daily close and sales are dated by it; do not call `todayInTz` for a store's day in new code. A run is the organisation's and keeps `orgToday`.
- **Two interfaces.** The present one (`apps/web/src/app/Shell.tsx`) and one being built beside it (`apps/web/src/next/`, loaded only for the people shown it). Which one a person sees is `shellVariant` in `packages/contracts/src/uiVariant.ts`: their own setting (`auth.members.ui_variant`), else, for a person of a store, that store's (`inventory.stores.ui_variant`), else the present one. `app/ShellSwitch.tsx` draws it and falls back to the present one when the new one cannot be loaded or fails. Both read and write the same data: no server rule may depend on which one sent a request.
- **The new interface (`apps/web/src/next/`).** Every screen has an address under `/n/` (`next/app/routes.ts`: `pathOf` writes it, `parsePath` reads it and refuses what is not a UUID or a day; nothing else builds an address); the present interface uses none, and `leaveNextAddress` resets it before `Shell` reads the path as a tab. Who has which bar and may open which screen is `next/app/access.ts` (permissions, never role names); where a start opens is `next/app/landing.ts` (a notification's link, the address, the screen left under half an hour ago, the first screen). A link from a notification is a start parameter, `packages/contracts/src/startParam.ts`. `next/__tests__/boundary.test.ts` holds the line: only `app/ShellSwitch.tsx` imports `next/`; `next/` imports nothing from `src/pages`, `src/app` or `src/components`; only `next/platform/` knows Telegram; screens reach the API through `next/data/`; no file over 400 lines. Its code must stay out of the startup chunk, and anything it imports at start must not build zod schemas at the top level. Page tests there are the files named `*.page.tsx`; `pnpm test:pages` runs them with happy-dom, apart from the unit tests and each with fresh modules (`next/testing/dom.ts` says why). It animates no change of screen.
- **Numbers typed by people** go through the shared decimal field / parser in `packages/ui` (`useDecimalField`, `readDecimalText`), which keeps the raw text while typing and reads separators per UI language.

## i18n

Four catalogs in `packages/i18n/src/catalogs/` (`en.ts` defines the key type). Server errors are thrown with the i18n key as the message. `packages/i18n/src/__tests__/catalog-lint.test.ts` is a CI gate (rules in `packages/i18n/src/lint/rules.ts`, their word lists and allow-lists in `lint/terms.ts`): placeholders identical across languages, Uzbek ʻ/ʼ (not ASCII apostrophes), CLDR plurals (ru needs one/few/many/other and `#` in `one`), no developer terms, zh full-width punctuation, and the decided glossary (审核, 验收 / 确认收货, 商品, 采购员, 日结). Product decisions behind these rules are recorded in `../Fine/docs/redesign/16-决策记录.md`.

## Deploying

Deploys run from a developer machine, only when the owner asks:

```bash
COMPASS_DEPLOY_HOST=ubuntu@<host> COMPASS_DEPLOY_KEY=<key> \
  COMPASS_BASE=https://compass-alpha.sphinxr.workers.dev bun run scripts/deploy.ts
bun run scripts/deploy.ts --rollback --dry   # show what a rollback would restore
```

- The script refuses a dirty tree, a HEAD that is not the tip of origin/main, a commit without green CI (read with `gh`, so it must be installed and logged in), a release older than the live one, or any run in purchasing/delivering/amending (`--allow-active-run` exists; don't use it without the owner). It also refuses when the nightly backup looks broken (`--allow-stale-backup`, same rule), when it cannot confirm that the database role is subject to row-level security (`--skip-rls-check`, same rule), and when the server's bun, pnpm or node is off `.bun-version`, `packageManager` or `engines.node` (`--allow-toolchain-drift`, same rule). A check that cannot run counts as failed.
- After the extract, the new release's worker reads the server's `.env` with its own rules (`apps/worker/src/config.ts`), which stop it at start on a setting it cannot read. A failure between the extract and the restart, that check included, puts the previous release back without restarting; `.deploy-incomplete` on the server marks a tree that never ran. A release whose api does not come up after the restart is put back the same way and the previous one restarted, unless the api answers on the server itself (then nginx, the tunnel or the Worker is at fault). The extract removes the files the previous release shipped and this one does not (`.release-files` on the server).
- When the release has a migration to apply (`pnpm --filter @compass/db migrate --pending` lists them), the deploy takes a backup first and stops if it fails (`--allow-stale-backup`, same rule). The web bundle is built before the migrations and swapped in just before the restart.
- Every step has a time limit, and ssh drops a connection that has not answered for two minutes. On the server, steps run one at a time under `/home/ubuntu/.compass-deploy.lock` and end before the deploy gives up on them. Before shipping, the deploy checks that the smoke browser starts; after the restart it waits for `/health/ready`, and the server smoke requires `/health/version` to name the release just deployed, from an api started after the restart.
- It runs the unit tests locally first, then: snapshot of the live release for `--rollback`, upload of the release git sees (never an ignored file, an `.env` or a key: `scripts/lib/release.ts`; rsync of changed files into a staging copy on the server, which builds the tarball; scp of the whole tarball where rsync is missing), migrations, restart, and three smokes against `COMPASS_BASE`: server (`scripts/smoke.ts`, including the realtime probe and "dev login is off"), render, and a deep browser walk that stubs login and every mutation.
- The SSH host key is pinned in `infra/deploy/known_hosts`.
- Browser smokes and `tests/e2e` honour `PLAYWRIGHT_CHANNEL=chrome` to run on an installed Google Chrome instead of Playwright's bundled build (needed where Playwright ships no build, e.g. Ubuntu 26.04). On a machine with no IPv6 route, `SMOKE_IPV4=1` makes the browser smokes reach `COMPASS_BASE` over IPv4 without QUIC; there, Chrome's own attempts fail with `ERR_QUIC_PROTOCOL_ERROR` / `ERR_CONNECTION_RESET` while the server smoke passes.
- The browser smokes find everything by `data-testid` (or by role and structure) and walk four personas (super admin, store manager, store staff, purchaser); they read no copy and expect no particular bar, so `SMOKE_LOCALE=ru` passes too. Removing or renaming a `data-testid` they use fails a deploy smoke: update `scripts/browser-smoke*.ts` in the same PR (`scripts/__tests__/smokeLookups.test.ts` lists the ids and checks the pages still have them). The render smoke then walks the same four personas switched to the new interface (frame, bar, addresses, reload); on a rollback to a release from before its frame the deploy leaves that walk out (`COMPASS_SMOKE_NO_NEXT_SHELL=1`).
- The Cloudflare Worker (`infra/cloudflare/app-proxy`) is deployed separately with wrangler, not by `deploy.ts`.
- Production switches: `COMPASS_ALLOW_BULK_PURGE` (bulk wipes are refused in production without it); `CLIENT_IP_PROXY_KEY` (the Worker's trusted client-IP header for rate limiting; see that README).
