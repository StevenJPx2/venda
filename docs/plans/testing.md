# Testing: simulation, screenshots and a production check

Status: **proposed**. Built before slice 6.

Venda's behavior is proved by three layers, all in CI:

- **Deterministic simulation tests (DSTs):** the whole app in-process, under
  many concurrent actors, checked after every step. They are part of
  `pnpm check`.
- **A screenshot suite** (`pnpm ui`): the built Worker and admin on workerd
  in Playwright, for what only a browser shows.
- **A production smoke test**, run after every deploy.

Unit tests and `packages/core/test/mistakes.ts` sit beneath them. There are
no hand-run demo pages: these layers are the proof.

## Deterministic simulation

- `pnpm dst` runs seeds 1 to 500. It finishes in under 30 seconds and runs
  inside `pnpm check`.
- A nightly CI job runs 20,000 fresh seeds and prints any failing seed.
- `pnpm dst --seed 81234` replays one run exactly and prints every step.
- A seed that has ever failed goes into `test/dst/seeds.ts` and runs on
  every check.

### What a run is

- One database (`node:sqlite` in memory, with the real migrations) and one
  key-value store, shared by two or three app instances. Each instance stands
  for a Worker isolate, with its own caches.
- A seeded scheduler decides which waiting step runs next. Every database
  query, batch and key-value call waits for its turn, so any interleaving can
  happen, and the same seed always gives the same one.
  - Batches stay all-or-nothing, like D1's.
  - Key-value reads may see an older value for a while, like Workers KV.
- Time comes from Effect's `TestClock`, and randomness from a seeded
  `Random`. Nothing reads the real clock.
- Every request goes through the app's `fetch`, so routes, sessions, CSRF
  checks and the contract are exercised.

### Actors

Each run starts 3 to 8 actors, each with a role and its own cookie jar.
Actors make requests on any instance:

- **An editor tab:** opens an entry, autosaves, publishes, unpublishes,
  trashes, restores, and sometimes closes without saving. Two tabs can
  belong to one person.
- **The CLI:** the real `@venda/cli` code, whose fetch is the app's: `pull`,
  `push` of changed files, `resolve` after a conflict.
- **An administrator:** edits `site.ts`, imports a folder, changes a role,
  disables a person. Slice 6 adds model edits.
- **A reader:** reads `/api/content` and `/api/site`.

### What is checked after every step

- **No lost or doubled writes:** every write the app confirmed is in
  `content_revisions` exactly once, and every refused write left nothing.
- `content_files` holds each path's latest revision.
- The index equals a fresh rebuild from the files.
- A working record's revision only goes up, and `dirty` matches whether
  its saved edits differ from its file.
- A trashed slug stays reserved, and restore returns a draft.
- Readers see only published entries that fit their model.
- Every answer is a success or a declared refusal (`Conflict`,
  `EditedElsewhere`, `IndexChanged`, ...). Any 500 fails the run.

### Limits

- Each batch is counted against D1's limits: 100 bound parameters per
  query and 1,000 queries per request. A run fails if either is exceeded.
- Workerd's own D1, the Nitro build and the static admin are covered by the
  screenshot suite.

## Screenshot suite

- `pnpm ui` builds the Worker and admin, starts them on workerd with fixed
  content, and drives Chromium with Playwright. The browser clock is fixed.
- It compares screenshots of each key screen with saved images in
  `ui/screenshots/`: sign-in, the collection list, an entry list, the editor,
  Trash, Settings → General, People and Tokens, each at 1280px and 390px.
- It runs three flows by clicking: sign in, edit with autosave, publish.
- Screenshots are made in Playwright's pinned Linux image
  (`mcr.microsoft.com/playwright`), locally through Docker and directly in
  CI, so fonts and rendering match. `pnpm ui --update` saves new images;
  their diff is reviewed in the commit.

## Production smoke test

After each deploy, CI checks `venda.stevenjohn.co`, `app.venda` and
`api.venda`. It writes nothing.

- `/api/health`, `/api/site` and a published entry answer, with
  `Access-Control-Allow-Origin: *`.
- `/` redirects to `/admin/`, and the admin's page and assets load.
- A smoke account (contributor role, password in the GitHub secret
  `VENDA_SMOKE_PASSWORD`) signs in, reads its session and signs out.
- The landing's home and blog pages answer.

## Local development

`pnpm dev` runs the Worker on workerd with hot reload, sample content from
`dev/content`, the dev owner, and the tunnel to the admin. The Worker has no
localhost-only helpers.

## The gate

- Before every commit: `pnpm check` (now with the DSTs) and `pnpm ui`.
- CI: `check` and `ui` on every push and pull request; on `main`, deploy,
  then the smoke test; DSTs nightly.

## Delivery

1. The scheduler, the shared-instance setup and the checks, with editor-tab,
   CLI, administrator and reader actors. The existing concurrency tests in
   `packages/core/test` stay as named cases.
2. The screenshot suite and its first images.
3. The smoke test and its account.
4. `pnpm dev` in place of `pnpm try`; `try/`, `e2e/`, the pages' tunnel
   route and the helpers `/cli/`, `/files/` and `/compile-mistakes` deleted;
   the README, `docs/architecture.md` and CI updated to match.
