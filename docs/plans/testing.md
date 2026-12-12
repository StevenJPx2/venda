# Testing: simulation, screenshots and a production check

Status: **in progress**; steps 1 and 2 are built. Unit tests and the
mutation gate are paused: `pnpm check` and CI run the DSTs only, and the
unit tests will be cleaned up later. All of it comes before slice 6.

Venda's behavior is proved by three layers, all in CI:

- **Deterministic simulation tests (DSTs):** the whole app in-process, under
  many concurrent actors, checked after every step. They are part of
  `pnpm check`.
- **A screenshot suite** (`pnpm ui`): the built Worker and admin on workerd
  in Playwright, for what only a browser shows.
- **A production smoke test**, run after every deploy.

Unit tests and `packages/core/test/mistakes.ts` sit beneath them. There are
no hand-run demo pages: these layers are the proof.

## Unit tests: properties and mutation

Unit tests check behavior, not wording.

- **Properties:** a rule is checked against generated inputs (Effect's
  `Arbitrary`, through the helpers in `packages/testing`). A failure
  prints the smallest input that breaks the rule, the seed and a replay
  token.
  - Runs use seed 1, so a check is the same every time.
    `VENDA_SEED=<number>` tries other inputs.
  - Printers are checked by round trip: what is written reads back the
    same.
  - Errors are checked by their tag, never by their message. UI words are
    never checked word for word.
- **Mutation:** `pnpm mutate` uses Stryker to make small changes to each
  package's code. The package's unit tests must fail for each change.
  - Score: changes caught (killed or timed out) out of all counted.
  - Each package has a floor in `mutation.json`. A score below its floor
    fails `pnpm check`. Floors only go up: `pnpm mutate --raise`.
  - Only changed code runs again. Stryker's incremental file lives in each
    package's `node_modules/.mutation` and is not committed.
  - A full run (`pnpm mutate --force`) takes about 8 minutes on 10 cores,
    and records each package's seconds in `mutation.json`.
  - Stryker uses one test process per core but one, and at most one per GiB
    of memory.
  - CI splits the files into four shards of about equal cost (`--shard`),
    each a runner of its own, then adds up their counts and checks the
    floors (`--merge`). Each shard keeps main's results in R2, so a push
    only tests changed code again.
  - `.vue` files are not mutated; the screenshot suite covers them.


## Deterministic simulation

The simulation lives in `packages/server/test/dst/`.

- `pnpm dst` runs seeds 1 to 500 over eight shard files in parallel, in
  about 30 seconds, inside `pnpm check`.
- Every night, stevenjohn.co's CI (the `venda` pipeline in
  `StevenJPx2/web`) runs 20,000 seeds that have not run before and marks any
  failing seed on the commit.
- `pnpm dst --seed 81234` replays one run exactly and prints every step.
- A seed that has ever failed goes into `seeds.ts` and runs on every check.

### What a run is

- One `node:sqlite` database with the real migrations, shared by two app
  instances, as Worker isolates share one D1 database. Each instance has its
  own view of a shared key-value store.
- A seeded scheduler runs one actor at a time. Every query, batch and
  key-value call waits for its turn, and the scheduler picks the next one
  only when nothing runs, so any interleaving can happen and the same seed
  always gives the same one.
  - Half the seeds pick the next step at random. The other half give each
    actor a priority and demote the running one now and then, so one actor
    can get far ahead of another.
  - Batches run whole, like D1's.
  - A key-value read may return what that instance read up to a minute
    earlier, like Workers KV.
- `Date` is fake and moves only when the scheduler steps. IDs, tokens and
  salts come from the seed. Hashing, key derivation and the CLI's disk work
  count as their actor running.
- Every request goes through the app's `fetch`, so routes, sessions, tokens
  and the contract are exercised.

### Actors

Each seed picks its own mix: 1 to 6 slugs to work on (few means many
collisions), 1 to 5 editor tabs, 0 to 2 scripts and 0 to 2 CLIs. The owner
first imports
a collection, invites an editor, an author and a contributor, gives the
author an entry and makes an API token.

- **An editor tab**, as one of those four people: opens copies and keeps
  them, so its revisions go stale; saves, publishes, unpublishes,
  republishes, trashes, restores from Trash and creates entries.
- **A script** on the API token: reads files and writes them back from the
  SHAs it read.
- **The CLI:** the real `venda` code, in a folder of its own: `pull`, edits
  to a few files, `push`, and after a conflict `resolve` and `push` again.
- **The administrator:** saves `site.ts` from the SHA it read, changes
  people's roles, disables someone or lets them back in, and imports
  entries.
- **A reader:** reads `/api/content`.

### What is checked after every step

- **No lost writes:** each revision of a file was written from the file's
  previous SHA.
- **No missing writes:** every write the app confirmed has its revision.
- `content_files` holds each path's latest revision.
- **The index is a fresh reading of the files:** each collection's model as
  its `config.ts` declares it, and each entry file indexed with its SHA,
  draft state, date and fields as the app's reader reads it, or listed as a
  problem when it does not fit.
- A copy marked clean holds the fields of the file it started from.
- A reader is served only an entry that was published with those fields at
  some moment while it read.
- A working record's revision never goes back, and a trashed entry has no
  file.
- Every answer is a success or a declared refusal (`Conflict`,
  `EditedElsewhere`, `Forbidden`, ...). A `400` fails the run unless it is
  a refusal an editor meets in normal use, such as "There are no changes to
  publish". Any 500 fails it.
- Each statement counts against D1's limits: 100 bound parameters per query
  and 1,000 queries per request.

Workerd's own D1, the Nitro build and the static admin are covered by the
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

- Before every commit: `pnpm check` (with the DSTs) and `pnpm ui`.
- stevenjohn.co's CI: `check` and `ui` on every push to `main` and every
  pull request; on `main`, deploy, then the smoke test; DSTs nightly. Lint,
  typecheck, the DSTs and the end-to-end suite run at once, each in its
  own container.

## Delivery

1. The scheduler, the shared instances, the editor, script, administrator
   and reader actors, and the history and confirmation checks. The existing
   concurrency tests in `packages/core/test` stay as named cases.
2. The real CLI as an actor, imports and disabling people, and the index,
   clean-copy and reader checks.
3. The screenshot suite and its first images.
4. The smoke test and its account.
5. `pnpm dev` in place of `pnpm try`; `try/`, `e2e/`, the pages' tunnel
   route and the helpers `/cli/`, `/files/` and `/compile-mistakes` deleted;
   the README and `docs/architecture.md` updated to match. The `venda`
   pipeline in `StevenJPx2/web` runs `pnpm ui` in place of `pnpm e2e`, the
   smoke test after deploys, and the nightly seeds.
