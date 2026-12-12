# Slice 7: the CLI and deployment

Status: **done**.

- `venda init <dir>` writes a starter content folder: `site.ts`, a posts
  collection with one post, and a pages collection. It refuses a folder that
  is not empty. `venda import` brings it into a site.
- `venda types [dir] -o venda.d.ts` writes TypeScript types from each
  collection's `config.ts`: one interface per collection (`JournalData`) and
  `VendaCollections`, by folder. Rich text is `RichTextDoc` from
  `@venda/nuxt`; a choice is the union of its options.
  - Both work offline, with no login.
- `pnpm deploy:site <site.wrangler.json> [--setup] [--dry-run]` builds and
  deploys a site's Worker from this repository.
  - `--setup` creates the D1 database and KV namespace the file names
    without ids, and writes the ids back.
  - The hosted site deploys this way in CI.
- The hosted deployment already runs on `@venda/server`.

## Part 2: media in R2

- Files live in an R2 bucket (binding `VENDA_MEDIA`, through the `media`
  storage mount; memory in the simulation). A `media` table holds each
  file's id, name, type, size, alt text, who uploaded it and when.
- API:
  - `POST /api/admin/media?name=&type=` with the file's bytes as the body:
    anyone signed in. At most 25 MB; images, PDFs, audio and video only.
  - `GET /api/admin/media?q=&cursor=`: newest first, 60 a page, searched by
    name.
  - `PATCH /api/admin/media/:id` (`{ alt }`) and `DELETE`: administrators
    and editors.
  - `GET /api/media/:id/:name`: the file, public, cached for a year. Ids are
    random and never reused, so a URL never changes what it shows.
- An upload answers its absolute URL, which image fields and rich text
  store. Deleting a file does not change entries that use it.
- Admin: a Media screen (a grid with upload, search, alt text, copy URL and
  delete). Image fields and the writer's feature image choose from it, and
  can upload there first.
- `pnpm deploy:site --setup` also creates the bucket, `<name>-media`.
- The simulation uploads, reads back and deletes files as it runs.
