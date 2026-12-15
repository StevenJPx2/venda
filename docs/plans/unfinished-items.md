# Plan: the unfinished items of sections 1, 3 and 10

The roadmap's partly done and not started items before step 8, built on Nitro v3.

## Nitro v3

- Move to the latest Nitro v3 release (`3.0.261211-rc`).
- Its new names: the `kv` config (was `storage`), `useKV` from `nitro/kv` (was `useStorage`).
- Use Nitro for what it already does well:
  - KV mounts for storage drivers (R2, KV, filesystem, S3, Redis).
  - `nitro/cache` for the object cache.
  - Tasks and `scheduledTasks` for jobs on a timer (Cloudflare Cron Triggers come from the config).

## Lifecycle

- **Unpublish on a date**: `unpublishAt` in the frontmatter. Reads hide the entry from that time on, the same way a future `publishedAt` hides it now. The editor sets it next to the publish date.
- **Purge trash after 30 days**: a daily Nitro task, `content:purge-trash`, removes trashed entries older than 30 days. The history keeps their text.
- **Revisions with field comparison and restore**: a History panel in the editor lists an entry's revisions; picking one shows the fields that differ, side by side, and Restore puts that version into the working copy.
- **Comments with moderation**: a `comments` table; readers post through the public API (pending until approved, unless the site says otherwise); editors approve, mark as spam or delete under Content → Comments.

## Core

- **Object cache**: `nitro/cache` functions keep site settings, menus and taxonomy reads; every content write clears them.
- **Storage mounts**: the `kv` and `media` mounts take any unstorage driver from the install's settings (filesystem, S3, Redis), with KV and R2 as the Cloudflare defaults.
- **Durable Object SQLite**: built, then dropped. D1 already gives one database per site with read replication; a Durable Object would send every request through one object and cost more per request.
- **Secrets**: a guide to the secrets an install holds and how to rotate each.
- **Schema evolution**: a model change that would leave entries invalid shows which entries and why before it is saved; renaming a field moves its values.

## Admin

- **Dark mode**: a light, dark or system switch in the account menu, remembered per browser.
- **UI translations**: the admin's words in message files, picked by the browser language, with English and one more language to start.
- **Inline visual editing**: `@venda/nuxt`'s `<VendaEdit>` marks fields on the live site; with a preview link, clicking one opens that field in the admin.
