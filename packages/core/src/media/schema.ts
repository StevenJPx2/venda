import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// The media library's files: the bytes are in the media store under `id`.
export const media = sqliteTable(
  'media',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    type: text().notNull(),
    size: integer().notNull(),
    alt: text().notNull().default(''),
    uploadedBy: text('uploaded_by').notNull(),
    uploadedAt: text('uploaded_at').notNull()
  },
  table => [index('media_newest').on(table.uploadedAt, table.id)]
);
