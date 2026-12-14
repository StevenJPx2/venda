# Step 7: site structure

Roadmap step 7: taxonomies, menus, widgets, sections, page building, site
settings, redirects, SEO and theming hooks. Everything stays a file in the
content folder: no new kind of storage. Five slices, each shipped with its
API, admin screens, `@venda/nuxt` support and DST checks.

## Slice 16: page addresses and taxonomies

- A collection's `path` says where its entries live on the site: `/journal/:slug`,
  or `/` for a single. Public entries carry `path` (null without one); a
  translation's path starts with its locale (`/fr/journal/hello`). Menus, the
  sitemap and canonical URLs use it. Settings → Collections edits it.
- A new kind, `taxonomy`: its entries are terms (a text title, and any other
  fields). A taxonomy is hierarchical when it has a `parent` relation to itself,
  so categories nest and tags do not. Entries use terms through `relation`
  fields, as they use any collection.
- `?where=topics:design` on public lists: entries whose relation field holds
  that term, or for a hierarchical taxonomy that term or one inside it.
  Several `where`s all apply.
- Terms translate like any entry (`design.fr`), which finishes step 5's i18n.
- Admin: a relation to a taxonomy can create a missing term from the picker,
  published at once; a taxonomy's table shows each term's parent.

## Slice 17: menus

- A `menu` field type: a tree of items, each `{ label, to }` where `to` is an
  entry (`journal/hello`) or an address, with `children` up to three levels.
  Menus live in any collection; the try site keeps `main` and `footer` in a
  single, Navigation.
- Public reads add `href` to each item: the entry's `path` in the asked
  locale, or the address. An item for an unpublished entry or one without a
  path is left out.
- Admin: a menu editor: add, remove, move up and down, add an item under
  another; each link is a page found by search or a typed address.

## Slice 18: page building, sections and widgets

- A `blocks` field type: a list of blocks, each of a type the field declares
  with its own fields (`blocks: { hero: { label, fields } }`), stored as
  `{ type, ...values }`. Block fields are the types a list's group takes. (No
  rich text inside blocks yet: the file has one body.)
- The model editor offers a library of standard blocks to add: hero, text,
  image, gallery, call to action, quote.
- A new kind, `sections`: reusable blocks, in a `blocks` field. Any blocks
  field can place a section (`{ type: 'section', section: 'sections/footer-cta' }`);
  public reads put the section's blocks inline (one level: a section inside a
  section is left out).
- Widgets are blocks a public read fills: `entries` (a collection's latest, by
  count and `where`) gets its `items`. A widget area is a section a site
  places by name, like `sidebar`.
- Admin: a blocks editor (add by type, edit, move, remove); the field sheet adds
  and removes standard block types (their fields are changed in config.ts).
  `@venda/nuxt` gets `<VendaBlocks :blocks :components>`.
- Widgets: 5 entries unless `count` says (at most 20); 10 distinct widgets per
  read; a widget's own entries keep their widgets empty.

## Slice 19: site settings, redirects and theming

- `site.ts` adds `description`, `logo` (a media address), `social` (links) and
  `theme` (`accent` colour, `mode`: light, dark or system), all in
  Settings → General and on `GET /site`. Custom settings are a `single`
  collection, as before.
- Redirects in `site.ts` (`redirects`, so one file holds the site's settings
  and saves the same way): `{ from, to, status }`, exact paths or a `/*`
  prefix, which a `to` ending in `/*` carries over; an exact path wins, then
  the longest prefix. Settings → Redirects edits them; a save sends only what
  changed, and the rest of the file stays; `GET /redirects` lists them
  and `GET /redirects/match?path=` finds one. `@venda/nuxt` applies them when
  `redirects: true`.
- Theming hooks: `useVendaSite()` in `@venda/nuxt`, which also sets
  `--venda-accent` and `data-venda-mode` on the page.

## Slice 20: SEO

- An `seo` field type (`seo: { type: 'seo' }`, like menus and blocks, so it
  needs no model flag or panel of its own): title, description, image,
  canonical and noindex. Its input shows a search result preview.
- `GET /sitemap.xml`: published entries of collections with a `path`, with
  their last change and their translations as alternates; noindex ones left out.
- `GET /robots.txt`: from `site.ts`'s `robots`, paths to hide (everything
  allowed by default), edited in Settings → General, naming the sitemap.
- Both are served at `/api/` beside the API; `@venda/nuxt`'s `sitemap: true`
  serves them at the site's root. The sitemap needs the site's address.
- `@venda/nuxt`: `useVendaSeo(entry)` sets the title, description, Open Graph
  and canonical tags.
