# Slice 6, part 2: the last slots, an outside plugin, and the freeze

Status: **in progress**.

## The last three slots

Each ships with one real use in the default preset.

- **action**: a command in an entry's ⋯ menu.
  - `{ id, label, icon, kinds?, run(context) }`. `context` holds the admin
    runtime, the collection, the entry's slug and its copy's values.
  - Use: **Duplicate** makes a new entry from the copy's values, with
    `-copy` after the slug, and opens it.
- **panel**: a section of the editor's sidebar.
  - `{ id, label, kinds?, load }`. Its component receives `collection` and
    `edit` (an `EntryEdit`), like an editor.
  - The writer shows panels under its details; the form editor under its
    fields.
  - Use: **Reading time**, the word count and minutes to read of the body.
- **block**: a rich-text block written as a block tag, such as
  `<Callout tone="info">…</Callout>`.
  - `{ id, name, label, icon, props, load }`. `name` is the tag;
    `props` are its attributes and their defaults. Its component receives
    `props` and `setProps`, and holds the block's own text.
  - Editors that write rich text show registered blocks as editable boxes and
    offer them in the block menu. A tag no plugin registers stays kept,
    exactly as written.
  - Use: **Callout**, with a tone (info, warn).

## The outside plugin

- A separate public repository, `StevenJPx2/venda-plugin-example`, holds
  one plugin that uses each slot once.
- The admin app installs it as a `github:` dependency in a check-only
  preset, and CI builds and typechecks the admin with it.

## The freeze

- `@venda/admin` exports the plugin types as the stable API. The
  architecture doc's "provisional" note goes, and a short "Writing a plugin"
  section in the README replaces it.
- Later changes to these types need a new major version.

## Delivery

1. action and Duplicate.
2. panel and Reading time.
3. block and Callout.
4. The outside plugin, its CI check, and the freeze.
