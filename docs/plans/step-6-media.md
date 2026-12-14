# Step 6: the media library

Roadmap step 6. The library today: uploads to R2 (25 MB), a grid with search,
alt text, delete, and a public URL per file. Four slices, each shipped with its
API, admin screens and DST checks.

## Slice 12: organising files

- Folders: each file is in one folder (a name like `blog` or `team/2026`), or none.
  Folders exist while a file is in them; no empty folders to manage.
- Captions and a focal point (where the subject is, 0 to 1 across and down) on each file.
- Bulk actions: select several files, then move them to a folder or delete them.
- Filters: by folder and by kind (images, video, audio, documents), with the search.
- API: `PATCH /admin/media/:id` takes `alt`, `caption`, `folder` and `focus`;
  `POST /admin/media/bulk` moves or deletes up to 100 files; `GET /admin/media/folders`
  lists folders with their counts; the list takes `folder` and `kind`.

## Slice 13: usage, replacing and upload links

- Usage: where each file is used, found by its address in every entry's file and
  saved edits. `GET /admin/media/:id/usage`. The details sheet lists the entries;
  deleting a file that is used says how many entries use it. (Bulk delete does not
  look each file up.)
- Replace in place: `PUT /admin/media/:id/file` swaps the bytes, keeping the id and URL,
  so every entry shows the new file. Files are cached for an hour and revalidated by
  ETag (instead of a year), so a replaced file shows soon everywhere.
- Upload links: `POST /admin/media/upload-links` gives a URL that takes one file by
  `PUT`, for an hour, with no sign-in: for scripts, CI and site forms. The file is
  the creating person's upload. `venda media upload <file>…` uses the API directly,
  and `venda media link` prints a link with the `curl` that sends to it.

## Slice 14: image transformations

- `/api/media/:id/:name?w=640&h=360&format=webp&q=75`: resized and converted through
  Cloudflare's Images binding (`IMAGES`), cropped around the focal point when both
  sides are given. Widths and heights snap to a fixed set, so one image has a bounded
  number of versions (the free plan allows 5,000 a month).
- Each version is kept in R2 after it is first made, and removed with the file or
  when it is replaced.
- Without the binding (or when it fails) the original is served, so nothing breaks.
- Width and height are read at upload (the binding's free `info()`), shown in the
  admin and sent with each file.
- Responsive renderers: rich-text HTML gives Venda images a `srcset` and `sizes`;
  `@venda/nuxt` gets `<VendaImage>` and `mediaSrcset()`. (No width and height in
  rich text: an image node holds only its address.)
- The admin's grid shows 384-wide thumbnails.

## Slice 15: external sources

- A plugin slot, `mediaSources`: a component in the library's Add menu that hands
  back files or addresses. Additive; the frozen plugin API keeps every slot it had.
- Built in: "From a link", which imports a file from an address
  (`POST /admin/media/import`: same type and size rules as uploads).
- The example plugin shows a source: "Colour swatch" draws an SVG and uploads it.
