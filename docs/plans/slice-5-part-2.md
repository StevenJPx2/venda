# Slice 5, part 2: scheduling, preview and search

Status: **in progress**.

## Scheduling

- A file with a publish date in the future is already hidden from the public
  API until that time, and the index marks it `future`. So scheduling needs no
  clock job: publishing with a future date is scheduling.
- The admin says so:
  - The state reads "Scheduled", not "Future dated".
  - Publish reads "Schedule" when the copy's publish date is in the future.
  - The status line reads "Scheduled for <date>".
- Not in this part: scheduled unpublishing, and telling a static site to
  rebuild when the time comes (webhooks).

## Preview

- `previewUrl` in `config.ts` (`https://example.com/blog/{slug}?preview={token}`)
  turns on a Preview button in the entry's top bar.
- `POST /api/admin/collections/:collection/entries/:slug/preview` makes a
  token for anyone who can read the copy. It returns `{ token, expiresAt }`.
  - The token is random. The database keeps only its SHA-256, the entry and
    an expiry one hour away.
- `GET /api/preview/:token` needs no sign-in. It answers the entry as the
  public API would (`PublicEntry`), built from the working copy's saved
  edits, so the site shows the latest saved text. An expired or unknown token
  is `PreviewNotFound` (404).
- `@venda/nuxt` gains `usePreview(token)`, which reads that endpoint.
- Expired tokens are deleted when a new one is made.

## Search

- `GET /api/admin/search?q=` searches every collection the person can see,
  with the same visibility rules and matching as a collection's own search.
  It returns at most 20 hits: collection, slug, title and state.
- The admin gets a Search screen under Content, with the box in its header.
  Each hit opens its entry.
- New entries with no file yet are not searched here; the collection's own
  list still finds them.

## Delivery

1. Scheduling words in the admin.
2. Search: the endpoint, the core query and the screen.
3. Preview: the table, both endpoints, the button and `usePreview`.
4. The simulation reads previews and searches as it runs, and checks them
   against the index.
