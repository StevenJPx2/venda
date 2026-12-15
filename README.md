# Venda

![Signing in to the admin, finding a Journal post, editing its title and publishing it, then running venda history on the same file](docs/media/admin.gif)

Venda is a CMS that runs on Cloudflare Workers.

It is in early development.

- Your content is files: a folder per collection, a `config.ts` for its fields, and a Markdown file per entry.
- The files are stored in D1, and every version of every file is kept.
- Editors use the admin. Developers, scripts and agents use the `venda` command.
- A change made from an old copy of a file is refused, so nobody's work is written over.
- The design is in [docs/architecture.md](docs/architecture.md). Venda is built slice by slice on `main`.

## Try it

- Run `pnpm try`, then open `http://localhost:8794`.
- Open the admin and sign in as `owner@venda.local` / `try-venda-owner` (local only).
- In the admin you can:
  - write and publish entries
  - browse content and file problems
  - invite people and manage them
  - change your password
  - create or revoke API tokens
- Each slice has its own page of checks you can run.
- Each screen is a plugin, loaded when you open it. Permissions are checked by the API, not the screen.
- The admin is in English or French: the browser's language at first, then the one picked under Language in the account menu.

While it runs:

- Changes to the admin, Worker or CLI rebuild what depends on them.
- The Worker restarts after a successful build. A failed build keeps the last working version running; save again to retry.
- Open admin and try pages reload when the new version is ready. If you entered text, they ask before reloading.
- Type `r` and press Enter to rebuild everything without losing data.
- Changes to `try/content` are imported only into an empty database. They do not overwrite content you edited in D1.
- With a `.try-tunnel.json`, it runs a Cloudflare Tunnel that gives the admin and the try pages public addresses. They stay the same between runs, and are printed when it starts.
  - Anyone with the addresses can open them and sign in as the try owner, whose password is above. Share them with that in mind.
  - The try pages' helpers that act on your machine (running `venda`, reading and writing files, the compiler check) answer only on `localhost`.
  - Hot reload works only on `localhost`.
  - Pass `--no-tunnel` to skip the tunnel.

To set up the tunnel:

1. In Cloudflare, create a tunnel managed in the dashboard, with two public hostnames: one to `http://localhost:8805` (the Worker) and one to `http://localhost:8794` (the try pages).
2. Save its token in a file only you can read, such as `~/.cloudflared/venda-try.token`.
3. Add `.try-tunnel.json` (git-ignored) at the repository root, and install `cloudflared`:

```json
{
  "tokenFile": "~/.cloudflared/venda-try.token",
  "worker": "https://venda.example.com",
  "pages": "https://venda-try.example.com"
}
```

Between runs:

- `pnpm try` keeps the local database (`.try/data`): your content and its versions, the people and tokens you made, and your session.
- It rebuilds everything else: the build and the logs.
- An empty database gets `try/content` imported into it.
- `pnpm try --fresh` wipes the database too, so `try/content` is imported again.

## The venda CLI

For developers, scripts and agents. You need an API token (Account → API tokens).

```sh
pnpm venda init ./content                  # a starter folder for a new site; then `venda import ./content`
pnpm venda types ./content -o venda.d.ts   # TypeScript types from each config.ts, for the site's code
pnpm venda login --url https://cms.example.com --token YOUR_API_TOKEN
pnpm venda pull ./content                  # the site's files, and the SHA each was pulled at
pnpm venda status ./content                # what you changed since the pull
pnpm venda push ./content -m "Retitle"     # all of your changes in one write, or none
pnpm venda history journal/first-light.md  # recent versions; then `show --at` or `restore --to`
pnpm venda site set name="Hill Notes"
pnpm venda entry set journal autumn --set title=Autumn --markdown body=autumn.md
```

If a file changed on the site since your pull, the push is refused and nothing is written. To settle it:

1. Run `pnpm venda pull ./content`. It brings in the other changes and keeps yours.
2. Merge the file. `pnpm venda show <path>` prints the site's version.
3. Run `pnpm venda resolve <path> ./content`.
4. Run `pnpm venda push ./content`.

## Changing a model on a live site

- In the admin: Settings → Collections. Renaming a field there moves its values; the change shows which entries it rewrites before you save.
- From the CLI, for administrators:

  ```sh
  pnpm venda model rename journal mood feeling --check   # what would change; nothing is written
  pnpm venda model rename journal mood feeling           # the model and every entry, in one write
  pnpm venda model remove journal mood                   # drops the field and its values
  ```

- Either way, entry files, saved edits and entries in Trash all move with the model.
- A change that would leave an entry invalid is refused, and the entries are listed with the reason.
- After a change from the CLI, run `venda pull` so your folder has the new files.
- Pushing an edited `config.ts` works too, but a renamed field then counts as removed: saved edits lose its values, and every entry file must already use the new name. Use `venda model rename` for renames.

You can also set `VENDA_URL` and `VENDA_TOKEN` instead of saving a login.

Every command prints JSON with `--json`, and exits non-zero when it fails.

## Content files

The files keep this layout in D1, and when they are imported or exported:

```
content/
  blog/
    config.ts        export default defineCollection({ name: 'Blog', kind: 'posts', fields: { … } })
    hello-world.md   YAML frontmatter for the fields, Markdown for the body
```

- Entries are Markdown (GFM) with block tags such as `<Callout tone="info">`. Tag attributes must be plain data.
- Writes that do not fit the model are refused. Import keeps unreadable files, lists them as problems with their line, and never serves them.
- Drafts (`draft: true`) and entries dated in the future are not served either. Publishing with a future date schedules an entry: the admin calls it Scheduled.

## API

Public:

- `GET /api/health`
- `GET /api/site`: the site's name, address and screen descriptions.
- `GET /api/content/:collection`: published entries, newest first.
- `GET /api/content/:collection/:slug`: one published entry.
- `?expand=author,tags` on either: the published entries those relation fields name, in `related`.
- `GET /api/content/:collection/:slug/references`: published entries whose relations point to this one.
- `?locale=fr` on list and get: each entry as its published translation (`<slug>.fr.md`) where it has one, with `locale` saying which language came. The site lists its `locales` in `site.ts`.
- `GET /api/preview/:token`: an entry's latest saved edits, for a preview link. Tokens last an hour; an old or unknown one is `PreviewNotFound` (404).
  - These and `/api/site` allow any origin (`Access-Control-Allow-Origin: *`), so sites can read them from the browser.
- `GET /api/media/:id/:name`: an uploaded file. Cached for an hour (`Cache-Control: public, max-age=3600`), since a file can be replaced under its address; its ETag changes with each replacement.
- `GET /api/join/:token` and `POST /api/join/:token` (`{ name, password }`): see and accept an invitation.
- `POST /api/auth/sign-in` (`{ email, password }`): sets the `venda_session` cookie.

Signed in, with the session cookie or `Authorization: Bearer <API token>`:

- `GET /api/auth/me`, `POST /api/auth/sign-out`, and `POST /api/auth/password` (`{ current, next }`; ends your other sessions).
- `GET /api/users` and `PATCH /api/users/:id` (`{ role?, status?, name? }`): administrators only.
- `GET /api/invitations`, `POST /api/invitations` (`{ email, role }`) and `DELETE /api/invitations/:id`: administrators only.
- `GET /api/tokens`, `POST /api/tokens` (`{ name }`) and `DELETE /api/tokens/:id`: your own tokens.
  - The secret is shown once, when the token is made.
  - Making a token needs a signed-in session, not a token.
  - A token may carry `expiresInDays` (1 to 365); without it, it does not expire. A token acts with its owner's full rights, so set one.
- `GET /api/admin/collections`, `GET /api/admin/collections/:collection/entries` (paged; `?q=` searches) and `GET /api/admin/collections/:collection/entries/:slug`: what the admin shows.
  - Administrators and editors also see drafts and future-dated entries.
  - Authors and contributors see published entries only.
- `GET /api/admin/search?q=`: up to 20 entries from every collection whose slug or fields hold the words, with the same visibility.
- `POST /api/admin/collections/:collection/entries/:slug/preview`: a preview token (`{ token, expiresAt }`) for anyone who can open the entry's copy. The admin's Preview button opens the collection's `previewUrl` with it.
- `GET /api/admin/content-problems`: files that do not fit their model, with their line. Administrators only.
- `POST /api/admin/collections/:collection/entries/:slug/unpublish` and `/republish` (`{ revision, sha }`): take an entry off the site as a draft, or put a clean draft back.
- `POST …/trash` (`{ revision, sha }`) removes the entry's file. Its saved edits and owner are kept, and its slug stays reserved.
- `POST …/restore` (`{ revision }`) brings a trashed entry back as a draft. `GET /api/admin/trash` lists trashed entries, paged.
  - These need permission to publish the entry: administrators, editors, or the author it is assigned to.
  - Each refuses a stale copy revision (`EditedElsewhere`) or file SHA (`Conflict`), and changes nothing.

Collections' models, for administrators:

- `GET /api/admin/models/:collection`: the model as `config.ts` writes it, its SHA, whether the file has comments, and how many entries, saved edits and entries in Trash it has.
- `PUT /api/admin/models/:collection` (`{ model, baseSha, renames, preview }`): changes the model.
  - `renames` maps old field keys to new ones. A field missing from the new model is removed, with its values.
  - A retyped field keeps a value only when it fits the new type. A date gains midnight UTC to become a date and time.
  - `config.ts`, every entry file holding a changed field, and every saved edit move together, or nothing changes (`Conflict`).
  - `preview: true` lists what would change and which entries would not fit, and writes nothing.
  - Entries that would not fit refuse the change (`EntriesDoNotFit`). So does an entry in Trash holding a changed field: restore it first.
  - A change that rewrites more than about 110 entries is too large for one request (`ModelChangeTooLarge`). Use `venda pull`, edit, `venda push`.
  - Saving prints `config.ts` again, so its comments are dropped. Its history keeps the old text.
  - Any write that changes a `config.ts`, such as `venda push`, moves saved edits to the new model the same way, without renames.
- `POST /api/admin/models` (`{ folder, name, kind }`): adds a collection. Posts and pages start with a title and a body.
- `DELETE /api/admin/models/:collection` (`{ baseSha }`): deletes a collection with no entries, saved new entries or entries in Trash (`CollectionNotEmpty`).

Media, kept in R2:

- `POST /api/admin/media?name=&type=` with the file as the body: anyone signed in. Images, PDFs, audio and video, up to 25 MB (`InvalidMedia`). Answers the file with its `url`.
- `POST /api/admin/media/import` (`{ url, folder? }`): fetches a file into the library, as an upload would. Administrators and editors only, since the server fetches the address. Only public http(s) addresses are fetched; private, loopback and link-local ones are refused (`InvalidMedia`), including after a redirect.
- `GET /api/admin/media?q=&cursor=`: files, newest first, 60 a page, searched by name.
- `PATCH /api/admin/media/:id` (`{ alt }`) and `DELETE /api/admin/media/:id`: administrators and editors.
  - Deleting a file leaves entries that use its address as they are.

The content files, for administrators and editors:

- `GET /api/admin/files`: every file's path, SHA and size.
- `GET /api/admin/files/read?path=`: one file's text.
- `GET /api/admin/files/revisions?path=`: a file's versions, newest first. Add `&before=<id>` for older ones.
- `GET /api/admin/files/revision?path=&sha=`: one version's text.
- `POST /api/admin/files` (`{ message, changes: [{ path, text | null, baseSha | null }] }`): writes up to 200 files at once.
  - Each file is written from the SHA it was read at.
  - All of the files are written, or none. `Conflict` names the first file that moved.
- `POST /api/admin/import` (`{ files: [{ path, text }] }`): brings up to 200 files in, over whatever is there. Files the site cannot read are kept and listed as problems. Administrators only.

Answers:

- An entry comes back as `{ collection, slug, publishedAt, data, html }`. The rich-text field is a document in `data`, and `html` is the same body as safe HTML (null without one), for sites that do not render documents.
- Errors are tagged JSON (`{ "_tag": "CollectionNotFound", ... }`), with one status code each.
- Roles are administrator, editor, author and contributor.
  - Only administrators manage people and invitations.
  - Authors can edit and publish entries assigned to them.
  - Contributors can save their own entries but not publish them.

## Writing a plugin

- A plugin is a package whose default export is an `AdminPlugin` from `@venda/admin`. List it after the preset in `apps/admin/app/utils/plugins.ts`.
- It contributes to these slots and nothing else:
  - `pages`: whole screens, in Content, Settings or the account menu.
  - `views` and `editors`: how a collection kind is browsed, and where its entries open.
  - `fields`: the input for a field type.
  - `actions`: commands in an entry's ⋯ menu.
  - `panels`: sections of the editor's sidebar.
  - `blocks`: rich-text blocks, written in files as block tags like `<Callout tone="info">`.
  - `mediaSources`: a place files come from, in the media library's Add menu.
  - `messages`: the plugin's words by locale, read by `useText()`.
- Screens can use four components the host app (apps/admin) provides. Nuxt registers them, so a plugin writes them without importing:
  - `AdminConfirm`: props `title`, `description`, `label`, and optional `busy` and `error`; binds `open` with `v-model:open`; emits `confirm`.
  - `AdminFeedback`: props optional `busy`, `error`, `empty`, `title` and `description`; emits `retry`. It shows the error, a loading line, or the empty text.
  - `AdminScreenHeader`: props `title`, optional `description`, `back` (an object with `to` and `label`) and `pending`; screen actions go in its default slot.
  - `AdminSecret`: props `value`, `title` and `description`. It shows a secret once, with a copy button.
- Components load when first shown. Icons are named literally (`i-lucide-…`) so the build can bundle them.
- Words a screen shows come from `useText()`: `t('my-plugin.save')` reads the plugin's `messages`, by locale (`{ en: {…}, fr: {…} }`), in the admin's language, English when it has none.
  - Page titles, links and action labels stay English in the plugin. Their translations are messages keyed `pages.<id>.title`, `pages.<id>.label`, `pages.<id>.description` or `actions.<id>.label`.
- The API is frozen. [venda-plugin-example](https://github.com/StevenJPx2/venda-plugin-example) uses each of the new slots and shows how a plugin outside this repository is installed.

## Configuration

- `VENDA_OWNER_EMAIL` and `VENDA_OWNER_PASSWORD` (required; the password needs at least 12 characters): the recovery owner.
  - The owner always signs in as an active administrator.
  - To recover access, change the password.
- `VENDA_VERSION` (optional): reported by `/api/health`.
- Workers bindings:
  - `VENDA_DB` (D1): content, its index and people.
  - `VENDA_KV` (KV): sessions.
- `VENDA_WRANGLER` (build only): a JSON file of the site's own Worker settings, laid over the local ones: name, account, database and KV IDs, domains and variables.

## Deploying

`venda.stevenjohn.co` runs on this repository:

- `app.venda.stevenjohn.co` and `api.venda.stevenjohn.co`: one Worker, `venda`. `/` opens the admin.
- `venda.stevenjohn.co`: the landing site, reading the API.

[stevenjohn.co's CI](https://github.com/StevenJPx2/web/tree/main/ci) runs on Cloudflare:

- Every push to `main` and every pull request runs `pnpm check`.
- A push to `main` that passes deploys the Worker, then the landing.
- Each commit gets a `stjhn-ci/…` status with the result and a link to the run.

To deploy by hand:

- The Worker: `pnpm --filter @venda/landing run deploy:venda`. It runs `pnpm deploy:site apps/landing/venda.wrangler.json`, which builds with that file and deploys.
- The landing: `pnpm --filter @venda/landing run deploy`.
- The owner password is a Worker secret, set once with `wrangler secret put VENDA_OWNER_PASSWORD`. [Secrets and rotation](docs/secrets.md) covers it and the other secrets.
- The site's content started from `apps/landing/content`, brought in with `venda import`. The site holds the live copy; use `venda pull` to get it.

## A new site

1. Write the site's Worker settings: a JSON file with `name`, `account_id`, a `d1_databases` entry (binding `VENDA_DB`), a `kv_namespaces` entry (binding `VENDA_KV`), `routes` and `vars.VENDA_OWNER_EMAIL`. Leave the ids out.
2. Run `pnpm deploy:site site.wrangler.json --setup`. It creates the database, namespace and media bucket, saves them in the file, builds and deploys.
3. Set the owner password once, as it prints.
4. Run `venda init ./content`, sign in, make an API token, then `venda import ./content`.

`--dry-run` builds and checks the Worker without uploading it.

## Repository

- `packages/content` (**`@venda/content`**): the file format.
  - Reads `config.ts` models as data and never runs them.
  - Converts frontmatter and Markdown with block tags to and from rich-text documents.
- `packages/contract` (**`@venda/contract`**): the HTTP API in Effect Schema (`HttpApi`), shared by the server and every client.
- `packages/core` (**`@venda/core`**): the domain in Effect.
  - The content files, their versions and index, working copies and the public reads (`/content`).
  - Accounts (`/auth`).
  - One Drizzle database (`/database`). Migrations live in `packages/core/drizzle`; make them with `pnpm --filter @venda/core db:generate`.
  - Permission checks are compile-time proofs ([gdp-ts](https://github.com/rauchg/gdp-ts)), made only in `src/auth/proofs/`. `test/mistakes.ts` lists code that must not compile.
- `packages/server` (**`@venda/server`**): the Nitro 3 host.
  - `pnpm --filter @venda/server build` builds the Cloudflare Worker, with D1 for content and everything else, and KV for sessions.
  - Locally it runs on workerd through `wrangler dev`, with local D1.
  - Migrations run at startup.
- `packages/cli` (**`@venda/cli`**): the `venda` command. `pnpm venda --help` builds and runs it.
- `packages/richtext` (**`@venda/richtext`**): the rich-text document format: validation, a safe HTML renderer and plain-text helpers.
- `packages/nuxt` (**`@venda/nuxt`**): a Nuxt module any Nuxt 4 site can install to read Venda content (`useVendaCollection`, `useVendaEntry`, `useVendaPreview`, `<VendaContent>`). See [its README](packages/nuxt/README.md).
- `packages/admin` (**`@venda/admin`**): the browser SDK, the plugin contract (not final yet) and a typed client built from `VendaApi`.
- `packages/views-core`: the content screens: collections, entries and their editing, content problems, Settings → General, and Settings → Collections (each collection's model and fields).
- `packages/pages-core`: the account screens: people, invitations, tokens, your account, and joining.
- `packages/editor-writer`: the Writer, the editor for posts.
- `packages/editor-form`: the form editor for every other kind of entry.
- `packages/fields-core`: one input per field type.
- `packages/editor-kit`: the parts both rich-text editors share.
- `packages/preset-default`: puts the first-party plugins together.
- `apps/admin` (**`@venda/admin-app`**): a static Nuxt 4.6 shell. The Worker serves it at `/admin/`, on the API's own origin.
- `apps/landing`: the Venda website, a Nuxt UI site built on `@venda/nuxt`. Its CMS's starting content is in `content/`.

The screen packages depend on the SDK, never on each other.

## Checks

```sh
pnpm format     # Prettier: formats every source file
pnpm lint       # Prettier check, ESLint in every package, then Oxlint (warnings denied)
pnpm typecheck  # tsc, plus Effect diagnostics in the Effect packages
pnpm test
pnpm build
pnpm dst        # simulation: seeds 1-500 of many editors, scripts and isolates at once
pnpm dst --seed 81234   # replay one seed and print every step
pnpm mutate:paused  # mutation tests (paused): each package's unit tests must catch small code changes
pnpm mutate:paused core --force  # one package, every change again
pnpm fallow     # dead code, complexity and duplication in the gated packages
pnpm check      # lint + fallow + typecheck + dst in one go
pnpm try        # start it and open http://localhost:8794 to try each slice by hand (--fresh: wipe its data)
```

- `pnpm lint:fix` formats and fixes what it can in one pass.
- The simulation (`packages/server/test/dst/`) runs the real app on two instances sharing one database, with editor tabs, scripts, the real `venda` CLI, an administrator and a reader working at once. A seeded scheduler interleaves every query, and the shared state is checked after every step: no lost or missing writes, the index is a fresh reading of the files, readers see only what was published. A failing seed replays exactly; add it to `seeds.ts`.
- Unit tests and mutation tests are paused: `pnpm check` and CI skip them, and they will be cleaned up later. `pnpm test` and `pnpm mutate:paused` still run by hand.
- Unit tests check behavior, not wording.
  - Rules are checked against generated inputs (`packages/testing`). Runs use seed 1. `VENDA_SEED=<n>` tries others.
  - Printers are checked by round trip, errors by their tag.
- Mutation tests (Stryker) change the code a little at a time. Each package's score must stay at or above its floor in `mutation.json`.
  - Only changed code runs again. `pnpm mutate:paused --raise` lifts the floors.
  - `pnpm mutate:paused --force` runs everything and records each package's seconds in `mutation.json`.
  - Shards: `--shard 2/4 --counts out.json`, sized by those seconds, then added up with `--merge`.
- Prettier formats everything (`.prettierrc.json`, 80 columns). Markdown, content fixtures and generated files keep their own formatting (`.prettierignore`).
- ESLint (flat config) handles code rules and blank lines. `eslint-config-prettier` stops it from disagreeing with Prettier.
  - Shared rules live in `eslint.config.shared.mjs`.
  - The Nuxt apps extend `@nuxt/eslint`'s `withNuxt()`. The other packages use `typescript-eslint`.
- Packages listed in `tools/new-architecture.json` also get Oxlint's vendored anti-slop and Effect rules, and the Fallow gate.
