# Slice 6, part 1: the model editor

Status: **proposed**.

Administrators define collections and their fields in the admin, the way
Directus's Data Model screen works, but the result is the same
`<collection>/config.ts` a developer would write. The rest of slice 6
(remaining slots, an external test plugin, freezing the plugin API) follows
in part 2.

## What it does

- A new screen, Settings → Collections, for administrators only.
  - It lists every collection: name, kind, folder and number of entries.
  - It opens a collection: its name, description, kind, title field, and its
    view and editor (from the installed plugins), then its fields.
- Fields can be added, edited, reordered, renamed, retyped and removed.
  - Each field has a key, a type, a label, help text, required, and its
    type's own options: `max` for text, `min` and `max` for numbers,
    `options` for select, `to` for relation.
  - Reordering works by dragging and by keyboard (move up, move down).
- A new collection gets a folder name, a name and a kind. Posts and pages
  start with a `title` text field and a `body` rich-text field, since they
  need both.
- A collection can be deleted only when it has no entries, including none
  in Trash. Deleting removes its `config.ts`.

## Saving

- The editor sends the whole new model, the `config.ts` SHA it was read at,
  and the field operations: rename `a` to `b`, remove `x`, retype `y`.
  - Operations are explicit because a rename cannot be told apart from a
    removal plus a new field by comparing models.
- Before saving, a preview shows what will change. For example: "Renames
  `excerpt` in 23 entries, 2 with saved edits and 1 in Trash." It uses the
  same endpoint with `preview: true`, and nothing is written.
- `config.ts` and every affected entry change in one write, or nothing
  changes:
  - Each entry file is rewritten: renamed keys, removed values dropped,
    retyped values converted.
  - Saved edits in `content_work` are rewritten the same way. Their revision
    goes up, so an editor open on that entry gets `EditedElsewhere` and
    reloads, instead of saving old keys.
  - Trashed entries are converted too. Their kept version gets a new
    revision, and `trash_sha` points at it, so restore still fits the model.
  - The index is rebuilt in the same batch, as with every write.
  - The write is guarded by the `config.ts` SHA, each entry's SHA and each
    working record's revision. Anything that moved refuses the whole write
    with `Conflict` or `EditedElsewhere`, and the editor offers to reload.
- D1 allows 1,000 queries per Worker invocation (Workers Paid), so a write
  has a measured cap on the entries it touches.
  - A change over the cap is refused with `ModelChangeTooLarge`, naming the
    count and the cap.
  - The message points to the CLI: `venda pull`, edit, `venda push`.
  - Adding a field, or editing labels, help or options, touches no entries
    and has no cap.
- Retyping converts only where the meaning is kept:
  - `text` and `textarea` both ways; `text` to `url`; `date` to `datetime`.
  - `text` to `select` when every value is one of the options.
  - `number`, `boolean` and the others only when no entry has a value.
  - Anything else is refused, listing the entries whose values would not
    convert.
- The rich-text field is the file's body, so renaming it changes only
  `config.ts`. Removing it drops every body, and the preview says so in
  plain words.
- Saving prints `config.ts` in the canonical form `site.ts` uses.
  - If the current file has comments, the editor warns that they will be
    removed and asks before saving.
  - Version history keeps the old text.
- `resolveModel` checks the model: one rich-text field, reserved keys, a
  text title field for posts and pages. The editor shows its messages next
  to the field.

## Concurrency

The simulation tests (`docs/plans/testing.md`) gain an administrator actor
that creates, edits and deletes collections. Its runs cover each of these
pairs, and each also has a named test:

- Two model saves from two tabs: the second gets `Conflict`.
- A model save and an autosave on an affected entry: one wins, and the other
  is refused. No saved edit keeps an old key.
- A model save and a publish, unpublish, trash or restore of an affected
  entry.
- A model save and a `venda push` touching the same entries or `config.ts`.
- A model save and an import.
- A delete of an empty collection while an entry is created in it: the
  delete is refused.

## Delivery

1. Contract and core: the API below, `printCollectionConfig` in
   `@venda/content` (round-trip tested against every `config.ts` in the
   repo), the rewrite and its guards behind an `IsAdministrator` proof, and
   the model actor in the simulation, with the D1 limit check proving the
   cap.

   ```sh
   GET    /api/admin/models/blog
   # → { model, sha, hasComments: true, entries: 23, saved: 2, trashed: 1 }
   PUT    /api/admin/models/blog
   #   { "model": {…}, "baseSha": "3f2a…", "preview": true,
   #     "operations": [{ "rename": "excerpt", "to": "summary" }] }
   # → { files: 24, entries: ["blog/hello.md", …], refused: [] }
   POST   /api/admin/models      { "folder": "events", "name": "Events", "kind": "records" }
   DELETE /api/admin/models/events   { "baseSha": "9c1e…" }
   ```

2. Admin: the Collections screen as a `views-core` page plugin, with the
   field list, the field sheet, the preview and the comment warning. Content
   problems' description becomes "Files that do not fit their model. Fix
   them in the admin or with `venda push`."
3. The screenshot suite: the Collections screen, the field sheet and the
   preview, and one flow that renames a field and saves.
