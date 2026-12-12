# Slice 6, part 2: the last slots, an outside plugin, and the freeze

Status: **done**.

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
    `props` are the attributes a new block starts with. Its component
    receives `props`, `setProps` and `readonly`, and shows the block's
    controls. The editor puts the block's text below them.
  - Every block tag is now editable: its text can change and its attributes
    are kept as written. A tag no plugin registers shows its name instead of
    controls. Plugins' blocks are offered in the "/" menu.
  - The editor names the node `vendaBlock`: ProseMirror reads a node named
    `block` as the `block` group, which dropped every other block.
  - Use: **Callout**, with a tone (info or warning).

## The outside plugin

- A separate public repository, `StevenJPx2/venda-plugin-example`, holds
  one plugin that uses each slot once.
- The admin app installs it as a `github:` dependency pinned to a commit.
  Every build typechecks it; it is listed only when
  `VITE_VENDA_EXAMPLE_PLUGIN=1` (set by `pnpm try`), so production builds
  leave it out.
- Its icons are bundled the same way as the workspace plugins'.

## The freeze

- `@venda/admin` exports the plugin types as the stable API. The
  architecture doc's "provisional" note goes, and a short "Writing a plugin"
  section in the README replaces it.
- Later changes to these types need a new major version.

## Delivery

1. **Done.** action and Duplicate.
2. **Done.** panel and Reading time.
3. **Done.** block and Callout.
4. **Done.** The outside plugin, its check in every admin build, and the
   freeze.
