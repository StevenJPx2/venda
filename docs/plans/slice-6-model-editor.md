# Slice 6, part 1: the model editor

Status: **done**. The API, its simulation and the admin screen are built.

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
  and its renames (old key to new key).
  - Renames are explicit because a rename cannot be told apart from a
    removal plus a new field by comparing models. Any other field missing
    from the new model is removed.
- Before saving, a preview shows what will change. For example: "Renames
  `excerpt` in 23 entries, 2 with saved edits." It uses the same endpoint
  with `preview: true`, and nothing is written.
- `config.ts` and every affected entry change in one write, or nothing
  changes:
  - Each entry file holding a changed field is rewritten: renamed keys,
    removed values dropped, retyped values converted.
  - Saved edits in `content_work` are rewritten the same way, and clean copies
    follow their files. This happens for any write that changes a
    `config.ts`, from the CLI or an import too (without renames there). Their revision goes up, so an editor open on that
    entry gets `EditedElsewhere` and reloads, instead of saving old keys.
  - Entries in Trash keep their file as it was. One holding a changed field
    refuses the change until it is restored.
  - The index is rebuilt in the same batch, as with every write.
  - The write holds only while the collection's files and working records are
    as they were read. Anything that moved refuses the whole write with
    `Conflict`, and the editor offers to reload.
  - An autosave or a copy opened while the model changes is refused or read
    again, so no saved edit keeps an old key.
- D1 allows 1,000 queries per Worker invocation (Workers Paid). Reading a
  collection again costs about one query per entry, and rewriting an entry
  about six.
  - The simulation measured about 700 queries for a rename across 114
    entries. A change is refused over a budget of 900 (about 110 rewritten
    entries) with `ModelChangeTooLarge`, naming the count and the limit.
  - The message points to the CLI: `venda pull`, edit, `venda push`.
  - Labels, help and options rewrite no entries, so they fit up to about 850
    entries.
- Retyping keeps a value only when it fits the new type; a date gains
  midnight UTC to become a date and time. A field cannot change to or from
  rich text while entries have a value. Anything else is refused, listing
  the entries whose values would not fit (`EntriesDoNotFit`).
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

The simulation tests (`docs/plans/testing.md`) have a modeler actor that
adds, renames, retypes and removes the journal's optional field, changes a
label, and creates and deletes an empty collection. Its runs cover these
pairs:

- Two model saves from two administrators: the second gets `Conflict`.
- A model save and an autosave on an affected entry: one wins, and the other
  is refused. No saved edit keeps an old key.
- A model save and a publish, unpublish, trash or restore of an affected
  entry.
- A model save and a `venda push` or a script touching the same entries.
- A model save and an import.

Not covered yet: deleting a collection while an entry is created in it.

## Delivery

1. **Done.** Contract and core: the API below, `printCollectionConfig` in
   `@venda/content` (every printed file is read back by the index in the
   same write), the rewrite and its guards behind an `IsAdministrator`
   proof, and the modeler actor in the simulation, with the D1 limit check
   measuring the cap.

   ```sh
   GET    /api/admin/models/blog
   # → { model, sha, hasComments: true, entries: 23, saved: 2, trashed: 1 }
   PUT    /api/admin/models/blog
   #   { "model": {…}, "baseSha": "3f2a…", "preview": true,
   #     "renames": { "excerpt": "summary" } }
   # → { sha: null, entries: ["blog/hello.md", …], saved: 2, trashed: 0, refused: [] }
   POST   /api/admin/models      { "folder": "events", "name": "Events", "kind": "records" }
   DELETE /api/admin/models/events   { "baseSha": "9c1e…" }
   ```

2. **Done.** Admin: the Collections screen as a `views-core` page plugin, with the
   field list, the field sheet, the preview and the comment warning. Content
   problems' description becomes "Files that do not fit their model. Fix
   them in the admin or with `venda push`."
   - Reordering uses native drag and drop plus up and down buttons; no new
     library.
   - A change of type to or from a number clears its limits.
