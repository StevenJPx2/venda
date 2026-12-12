# Slice 7: the CLI and deployment

Status: **done** (part 1). Media follows in part 2.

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
