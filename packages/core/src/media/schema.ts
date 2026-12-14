import {
  index,
  integer,
  real,
  sqliteTable,
  text
} from 'drizzle-orm/sqlite-core';

// The media library's files: the bytes are in the media store under `id`.
export const media = sqliteTable(
  'media',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    type: text().notNull(),
    size: integer().notNull(),
    alt: text().notNull().default(''),
    caption: text().notNull().default(''),
    // A path like `blog` or `team/2026`; empty for none.
    folder: text().notNull().default(''),
    // Where the subject is, 0 to 1 across and down; null for the middle.
    focusX: real('focus_x'),
    focusY: real('focus_y'),
    uploadedBy: text('uploaded_by').notNull(),
    uploadedAt: text('uploaded_at').notNull()
  },
  table => [
    index('media_newest').on(table.uploadedAt, table.id),
    index('media_folder').on(table.folder, table.uploadedAt, table.id)
  ]
);
