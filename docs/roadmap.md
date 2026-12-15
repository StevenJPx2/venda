# Venda platform roadmap

Goal: grow Venda into a framework-agnostic, full-featured CMS with feature
parity with EmDash (https://emdashcms.com), while keeping Venda's own
architecture, Vue admin and headless API.

**Clean-room rule.** EmDash is a feature reference only. Features are taken from
its public documentation and product pages, never from its source code. Do not
copy, translate or paraphrase EmDash code into this repository.

Work happens on the `platform` branch and merges to `main` when the whole
feature set is complete. SAFT stays on Sanity until that merge.

## Architecture decisions

The authoritative architecture is [architecture.md](architecture.md) (approved
2026-10-05): content and models as files in git, a live SQL index, Effect in
the core, a Nitro 3 host, and an admin whose features are plugins. Venda is
greenfield: nothing is kept for compatibility, and features from the first
generation return only as their slices build them. Decisions that carry over:
Venda runs headless or embedded in a site's server; framework packages stay
thin; rich text travels as a JSON document; every operation passes one
capability check.

## Feature inventory

Status: `[ ]` not started · `[~]` partial · `[x]` done.

### 1. Core and runtime
- [x] Server on Cloudflare Workers, run locally on workerd with hot reload of content edits (a Node target existed until slice 2b and was dropped)
- [x] Databases: D1, one per site, with read replication; Durable Object SQLite dropped (no gain over D1, and every request would pass through one object)
- [~] Storage and cache through Nitro storage mounts: sessions, media and kept reads each in a mount, and `VENDA_STORAGE` picks Workers KV, R2, KV over HTTP or memory for any of them ([storage](storage.md)); S3-compatible and Redis wait for their libraries, filesystem for a Node target
- [x] Versioned migrations from drizzle-kit, applied atomically at startup on every database
- [x] Object cache with invalidation on writes: public reads (entries, lists, menus, sections, settings, redirects) are kept in the `reads` Nitro storage mount until a file is written or a scheduled date passes
- [x] Secrets and key management guidance and rotation ([secrets](secrets.md))
- [x] Schema evolution on deployed sites without data loss: model changes preview and rewrite every entry, saved edit and trashed entry in one write, refuse changes that leave an entry invalid, and renames move values (admin, or `venda model rename|remove` from the CLI)

### 2. Content model
- [x] Collections as folders with a `config.ts` model, read as data; entries as Markdown files
- [x] Collections and models edited in the admin (writing `config.ts`)
- [x] Field types in models: text, textarea, rich text, number, boolean, date, datetime, tags, image, URL, select, relation, JSON
- [x] More field types: slug, email, color, multiselect, file, list (a repeater when it holds a group) and group; blocks move to page building (section 4)
- [x] Relations/references between collections (e.g. post → author), both directions: `many` for lists, `?expand=` and `/references` on the public API, an entry picker and a Referenced by panel in the admin
- [x] Singletons (single-entry collections such as a home page): the `single` kind opens straight into its one entry, created and edited in the admin
- [x] Internationalization: `locales` in site.ts, translations as `<slug>.<locale>.md` with their own lifecycle, `?locale=` on the public API, a language menu in the admin; terms translate like any entry
- [x] TypeScript type generation (`venda types`, from the content folder's `config.ts` files: every field type, each collection's relations, and the site's locales)

### 3. Content lifecycle
- [x] Draft / published status (`draft: true` in the file; future `publishedAt` stays hidden)
- [x] Draft edits that leave the live version untouched until published (working copy + published file)
- [x] Revisions with field comparison and restore: the History panel lists every version of the entry's file, shows the fields that differ from the copy, and restores them into it
- [x] Scheduled publishing: a future `publishedAt`, and `unpublishAt` takes it off the site on a date (the Unpublish panel in the editor)
- [x] Preview links for unpublished content, opened on the site
- [x] Trash / soft delete, restore; a daily Nitro task empties what has been in the trash for 30 days, and administrators can empty it now
- [x] Search across collections
- [x] Bylines / multiple authors per entry: a `relation` with `many: true` to an authors collection
- [x] Comments with moderation: `comments: true` on a model, readers post through the public API, administrators and editors approve them under Content → Comments, `useVendaComments()` in `@venda/nuxt`

### 4. Site structure
- [x] Taxonomies (flat tags, hierarchical categories, custom taxonomies): the `taxonomy` kind, `?where=` on lists, terms created from the picker
- [x] Navigation menus (nested, linking entries, terms or URLs): the `menu` field type, `href` on public reads, a menu editor
- [x] Widget areas and widgets: the `entries` block, filled by public reads; a widget area is a section
- [x] Sections (reusable content blocks): the `sections` kind, placed inline by public reads
- [x] Page layouts and a block library for page building: the `blocks` field type, standard blocks, a blocks editor and `<VendaBlocks>`
- [x] Site settings (title, logo, social links, custom settings): name, address, description, logo, links, theme and admin copy in `content/site.ts`, edited in Settings → General; custom settings are a single collection
- [x] Redirects manager: `redirects` in site.ts, Settings → Redirects, `GET /redirects` and `/redirects/match`, `@venda/nuxt` `redirects: true`
- [x] SEO: per-entry meta, Open Graph, canonical URLs, sitemap.xml, robots.txt: the `seo` field type, `useVendaSeo()`, `/api/sitemap.xml` and `/api/robots.txt`
- [x] Dark-mode and theming hooks for frontends: `theme` in site.ts, `useVendaSite()` sets `--venda-accent` and `data-venda-mode`

### 5. Media library
- [x] Uploads to object storage with size limits
- [x] Media library screen with search, folders, kind filters and bulk move and delete
- [x] Upload links (one file, no sign-in, for an hour); replace a file in place
- [x] Image transformations (resize, format, quality, focal-point crops) and responsive renderers
- [x] Alt text, captions and a focal point
- [x] Usage tracking (where each file is referenced)
- [x] External media providers (a `mediaSources` plugin slot; From a link built in)

### 6. Users and authentication
- [x] Server-side sessions, revoked on password, role or status changes
- [x] Multiple users and invitations
- [x] Roles: Administrator, Editor, Author, Contributor, enforced as capability proofs, including per-entry ownership for editing and publishing
- [ ] Passkeys (WebAuthn) as the primary login
- [ ] OAuth sign-in (Google first, then GitHub and others)
- [ ] Magic-link email sign-in and pluggable email providers
- [~] API tokens for scripts and CI (acting as their person; scopes to do)
- [ ] Audit log

### 7. Agents and automation
- [ ] Built-in MCP server with OAuth and per-token scopes
- [~] Content and schema CLI (init, types, pull, push, import, export, history, entry and site edits; publish and search to do)
- [ ] Agent skills describing Venda's APIs for coding assistants
- [ ] Webhooks on content events (rebuild static sites on publish)

### 8. Plugins
- [ ] Plugin API: lifecycle hooks, API routes, storage, settings
- [~] Admin extensions: pages, views, editors, fields, actions, panels and blocks (frozen in slice 6; dashboard widgets to do)
- [ ] Capability manifest approved at install time
- [ ] Sandboxed execution (Worker isolates)
- [ ] Plugin CLI: scaffold, test, bundle, publish
- [ ] Plugin registry and installation from the admin

### 9. Import, export and themes
- [ ] WordPress import (WXR files, REST API) including media and taxonomies
- [ ] Generic content import (JSON/CSV) and the Sanity migration script as a template
- [ ] Backups and restore (database + media)
- [ ] Site transfer between installs
- [ ] Seed files and starter themes/templates

### 10. Admin experience
- [x] Ghost-style writing canvas and schema-driven forms, as editor plugins
- [ ] Screens for every feature above
- [x] Inline visual editing from the live site: `<VendaEdit>` in `@venda/nuxt` outlines fields on a preview link's page, and a click opens the admin at that field (`?field=`)
- [x] Admin UI translations: English and French through `@nuxtjs/i18n`; plugins bring their own `messages` and read them with `useText()`; Language in the account menu
- [x] Dark mode: follows the system, or Light or Dark from the account menu (Appearance), kept per browser

### 11. Optional integrations (last)
- [ ] Decentralised identity login (AT Protocol)
- [ ] Paid content via x402 payments

## Release requirements

- `@venda/richtext` and `@venda/contract` export TypeScript source for workspace use; they must ship compiled JavaScript before `@venda/nuxt` (which imports both) is published to npm.

## Build order

Everything ships together, but work proceeds in dependency order:

The admin shell and plugin host came forward into slice 2b, carrying working
UI for the read path and accounts. Every slice after that ships its API, its
admin screens as plugins and its testable HTML together, for a tighter working
loop. Slice 6 finishes and freezes the plugin API.

1. Server, file format and read path (architecture slices 0 and 1). **Done.**
2. Users, roles, sessions, API tokens, because every later feature records who did what (slice 2). **Done.**
3. Structured rich text editing and the write path (slice 3). **Done.**
4. The D1 content store with every revision kept, and the agent CLI (pull, push, history, restore); then the content lifecycle: drafts vs live, scheduling, preview, trash, search (slices 4 and 5); then freeze the plugin API and finish the CLI (slices 6 and 7). **Done**, with a first media library.
5. Content model: new field types, relations, singletons, i18n, typegen ([plan](plans/step-5-content-model.md)). **Done**; translated taxonomies came with step 7.
6. Media library ([plan](plans/step-6-media.md)). **Done**.
7. Site structure: taxonomies, menus, widgets, sections, settings, redirects, SEO ([plan](plans/step-7-site-structure.md)). **Done**.
8. Framework adapters and renderers (Astro, Next.js, SvelteKit, Hono).
9. MCP server, CLI, webhooks, agent skills.
10. Plugins and sandbox.
11. Import/export, backups, themes.
12. Passkeys/OAuth/magic links polish, audit log, optional integrations.
