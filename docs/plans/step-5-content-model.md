# Step 5: the content model

Roadmap step 5: new field types, relations both ways, translations and type
generation. Singletons are already done (the `single` kind). Four slices,
built in this order, each shipped with its API, admin screens and DST checks.

## Slice 8: more field types

New types in `config.ts`:

- `slug`: lowercase words joined by hyphens, like `spring-launch`.
- `email`: an email address.
- `color`: a hex color, like `#6366f1`.
- `multiselect`: several of its `options`, stored as a list.
- `file`: any file from the media library (an image field stays for images).
- `group`: named sub-fields kept together, stored as an object:
  `{ type: 'group', fields: { street: { type: 'text' } } }`.
- `list`: a repeating value, stored as a list: `{ type: 'list', of: { type: 'text' } }`.
  Its `of` can be a group, which makes a repeater (a list of rows).

Rules:

- Sub-fields (a group's fields, a list's `of`) can be any type but rich text, group or list,
  except that a list's `of` can be a group. Two levels at most, so the schemas stay plain.
- Each value is checked against its field when the file is read, as every field is now.
- Changing a field's type keeps values that fit the new type, as now.

Admin:

- An input for each type in `@venda/fields-core`. The list and group inputs place
  the installed input for each sub-field, so a plugin that replaces an input
  replaces it inside lists and groups too.
- Settings → Collections: the new types in the type menu, a list's item type,
  and a group's (or a repeater's) own fields, edited with the same field sheet.
- `CollectionField` (contract) gains `to`, `items` and `fields` so inputs can read them.

Types: `venda types` writes each new type (a group as an object type, a list as an array).

## Slice 9: relations both ways

- `relation` gains `many: true`: a list of slugs instead of one.
- Public API: `?expand=author,tags` on list and get adds `related`, the published entries
  each named relation points to, by field. `data` keeps the slugs.
- Public API: `GET /content/:collection/:slug/references`: published entries that point
  to this one, with the collection and field that point.
- Admin: a relation input that searches the target collection's entries, and a
  "Referenced by" panel on the entry screen (drafts included, for signed-in people).
- No new table: references are found from the models (which fields point where) and
  SQLite's JSON functions on the stored entry data.
- `@venda/nuxt`: `expand` on its fetch helpers.
- Bylines (roadmap 3) become a `relation` with `many: true` to an authors collection; documented, no code.

## Slice 10: translations

- `content/site.ts` gains `locales`, like `['en', 'fr']`; the first is the default.
- A translation is its own file next to the entry: `<collection>/<slug>.<locale>.md`,
  whose slug is `<slug>.<locale>`. It is a whole entry: the admin starts one as a
  copy of the entry, to translate. (Built this way rather than holding only the
  translated fields, so every value a site shows in a language is one the
  translation's own publish approved.)
- Each translation has its own draft, publish, history and trash, as any file does.
- Lists (public and admin) show entries in the default language only; the
  language menu opens translations. Search finds translations too.
- Public API: `?locale=fr` on list and get: each entry with its published translation over it.
  `PublicEntry` gains `locale`.
- Admin: a language menu on the entry screen when the site has more than one locale.
- Translated taxonomies wait for taxonomies (step 7).

## Slice 11: types and wrap-up

- `venda types` covers relations (`many`), translations (`locale` on entries) and every new type.
- Docs, roadmap, landing copy and the stale "clean HTML" line updated.

## Out of scope

- A `blocks` field type: page building belongs with layouts and the block library (step 7).
