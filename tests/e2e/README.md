# End-to-end tests

Drives the real app in Chromium: the real api on a real database, the web
dev server, and the development login. Nothing is stubbed.

```bash
# Any Postgres 18 you can afford to lose. The database name must have
# "e2e" or "test" as a word (compass_e2e, test-x): every run drops the
# application schemas and rebuilds them from migrations + seed.
export E2E_DATABASE_URL=postgres://compass:compass@localhost:5433/compass_e2e

pnpm --filter @compass/e2e exec playwright install chromium   # once
pnpm test:e2e
```

The api and web servers are started for you (ports 3100 and 5273;
override with `E2E_API_PORT` / `E2E_WEB_PORT`). A server already
listening on either port stops the run instead of being reused: it may be
connected to another database, and only `E2E_DATABASE_URL` is reset.

`main-flow.spec.ts` walks the present interface from a fresh database
(one administrator plays every role, with many checks of the pages along
the way), and `render-count.spec.ts` and
`narrow-screen.spec.ts` measure the screens it leaves behind; their
project depends on main-flow's (`playwright.config.ts`), so running
either alone runs main-flow first. There
are no retries: a retry would replay the story on the database the first
attempt changed.

## The night story

`tests/night-story.spec.ts` tells one night of the business twice, once
with everyone in the present interface and once with everyone in the new
one, and then compares what the two nights left in the database
(`story/world.ts`, `whatTheNightLeft`).

- `story/night.ts` is the script: who does what, in which order, and what
  each person is then told is waiting for them. Each step is done by the
  person whose job it is (store staff, the store's manager, a purchaser),
  on a phone of their own.
- `story/classicDesk.ts` and `story/nextDesk.ts` are how a step is done in
  each interface. A step the new interface has no screen for yet is done
  the way a person in the pilot would do it: they go where it belongs,
  find the screen missing, tap "back to the old version" and do it there.
  `NOT_BUILT` in `nextDesk.ts` lists those steps with the roadmap item
  that builds each; a new screen moves its step out of the list.
- Each telling has an organisation of its own (`makeWorld`: the dev seed
  under another slug, plus three people), so it needs nothing from
  `main-flow.spec.ts` and leaves nothing for it.

`pnpm --filter @compass/e2e exec playwright test night-story` runs it
alone.

`pnpm --filter @compass/e2e exec playwright test --ui` opens the runner
with a live browser. Each step attaches a full-page screenshot to the
report; a failing run also keeps a trace under `test-results/`.

`@playwright/test` here and `playwright` in the root package.json (the
deploy's browser smokes) are pinned to the same exact version, so one
browser build serves both. Bump them together;
`scripts/__tests__/playwrightVersion.test.ts` fails otherwise (OPS-20).

## Writing a step

Find things the way a person does — by role and visible name — and reach
for a `data-testid` only where there is no name to go by (`nav-<tab>`,
`page-main-button`, `open-settings`). Sheets are `role=dialog`.

Text inside a region often has no whitespace between elements
(`Stores0/1 confirmed`), so match with `\s*` rather than a literal space.
