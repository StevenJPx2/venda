// The media library (docs/plans/slice-7.md, part 2). The row is written after
// the bytes, so a listed file can always be served; a failed upload may leave
// unlisted bytes behind, which nothing serves.
import type { Named } from '@gdp-ts/core';
import {
  InvalidMedia,
  MAX_MEDIA_BYTES,
  MEDIA_TYPE,
  MediaItem,
  MediaNotFound,
  MediaPage,
  type MediaKind,
  type UserId
} from '@venda/contract';
import { and, desc, eq, inArray, like, lt, or, sql } from 'drizzle-orm';
import { DateTime, Effect, Option } from 'effect';
import { randomSecret } from '../auth/crypto';
import type { CanEditFiles } from '../auth/proofs/can-edit-files';
import { Database } from '../database';
import { ftsParts, orderedBy, searchRows, searchRun } from '../search-text';
import { folderOf } from './folder';
import { ImageTransformer, TRANSFORMABLE } from './images';
import { media } from './schema';
import { MediaStore } from './store';

const PAGE = 60;

export type Row = typeof media.$inferSelect;

/** A file's name as its URL's last segment: letters, digits, dots and dashes. */
const safeName = (name: string) =>
  name
    .normalize('NFKD')
    .replaceAll(/[^\w.-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 120) || 'file';

const focusOf = (row: Row) =>
  row.focusX === null || row.focusY === null
    ? null
    : { x: row.focusX, y: row.focusY };

const itemOf = (row: Row, origin: string) =>
  new MediaItem({
    id: row.id,
    name: row.name,
    type: row.type,
    size: row.size,
    alt: row.alt,
    caption: row.caption,
    folder: row.folder,
    focus: focusOf(row),
    version: row.version,
    width: row.width,
    height: row.height,
    url: `${origin}/api/media/${row.id}/${encodeURIComponent(row.name)}`,
    uploadedAt: row.uploadedAt
  });

/** The file the row is, or MediaNotFound when no row came back. */
export const foundItem = (id: string, row: Row | undefined, origin: string) =>
  row === undefined
    ? Effect.fail(new MediaNotFound({ id }))
    : Effect.succeed(itemOf(row, origin));

/** Fails with MediaNotFound unless the file is listed. */
export const requireListed = (id: string) =>
  Effect.gen(function* () {
    const [listed] = yield* (yield* Database)
      .select({ id: media.id })
      .from(media)
      .where(eq(media.id, id));

    if (listed === undefined) return yield* new MediaNotFound({ id });
  });

/** An image's width and height, when the transformer can read them. */
export const sizeOf = (type: string, bytes: Uint8Array) =>
  Effect.gen(function* () {
    if (!TRANSFORMABLE.test(type)) return { width: null, height: null };

    const size = yield* (yield* ImageTransformer).size(bytes);

    return Option.match(size, {
      onNone: () => ({ width: null, height: null }),
      onSome: ({ width, height }) => ({ width, height })
    });
  });

/** Fails unless the bytes are a file the library takes. */
export const checkFile = (type: string, bytes: Uint8Array) =>
  Effect.gen(function* () {
    if (bytes.byteLength === 0)
      return yield* new InvalidMedia({ message: 'The file is empty' });

    if (bytes.byteLength > MAX_MEDIA_BYTES)
      return yield* new InvalidMedia({ message: 'Files can be at most 25 MB' });

    if (!MEDIA_TYPE.test(type))
      return yield* new InvalidMedia({
        message: 'Only images, PDFs, audio and video can be uploaded'
      });
  });

export const uploadMedia = <A>(
  user: Named<A, UserId>,
  file: {
    readonly name: string;
    readonly type: string;
    readonly bytes: Uint8Array;
    readonly folder?: string;
  },
  origin: string
) =>
  Effect.gen(function* () {
    yield* checkFile(file.type, file.bytes);

    // 16 characters of the 43 a secret has: enough to never repeat.
    const id = (yield* randomSecret).slice(0, 16);
    const row: Row = {
      id,
      name: safeName(file.name),
      type: file.type,
      size: file.bytes.byteLength,
      alt: '',
      caption: '',
      folder: yield* folderOf(file.folder ?? ''),
      focusX: null,
      focusY: null,
      version: 1,
      ...(yield* sizeOf(file.type, file.bytes)),
      uploadedBy: user.value,
      uploadedAt: DateTime.formatIso(yield* DateTime.now)
    };

    yield* (yield* MediaStore).put(id, file.bytes);
    yield* (yield* Database).insert(media).values(row);

    return itemOf(row, origin);
  });

const decodeCursor = (cursor: string | undefined) => {
  const [at, id] = (cursor ?? '').split('|');

  return at && id ? { at, id } : undefined;
};

// What each kind's types start with; a PDF is a document.
const KIND_TYPES: Record<MediaKind, string> = {
  image: 'image/%',
  video: 'video/%',
  audio: 'audio/%',
  document: 'application/%'
};

/** Files in `folder` and the folders inside it; those in none for an empty one. */
const inFolder = (folder: string | undefined) => {
  if (folder === undefined) return undefined;

  return folder === ''
    ? eq(media.folder, '')
    : or(eq(media.folder, folder), like(media.folder, `${folder}/%`));
};

export interface MediaQuery {
  readonly q?: string | undefined;
  readonly cursor?: string | undefined;
  readonly folder?: string | undefined;
  readonly kind?: MediaKind | undefined;
}

interface IdRow {
  readonly id: string;
}

/**
 * Files matching `search` through the media search index, newest first.
 * The index answers by the search's longest run and the full term is
 * checked on its candidates (search-text.ts).
 */
const searchedMediaRows = (query: MediaQuery, search: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const after = decodeCursor(query.cursor);
    const parts = ftsParts(
      'media_search',
      search,
      sql`(instr(lower(media.name), ${search}) > 0 OR instr(lower(media.alt), ${search}) > 0 OR instr(lower(media.caption), ${search}) > 0)`
    );
    const folder = inFolder(query.folder);
    const kind = query.kind
      ? like(media.type, KIND_TYPES[query.kind])
      : undefined;
    const past = after
      ? or(
          lt(media.uploadedAt, after.at),
          and(eq(media.uploadedAt, after.at), lt(media.id, after.id))
        )
      : undefined;

    if (folder) parts.push(folder);
    if (kind) parts.push(kind);
    if (past) parts.push(past);

    const idRows = yield* searchRows<IdRow>(
      sql`media.id AS id`,
      sql`media_search JOIN media ON media.rowid = media_search.rowid`,
      parts,
      sql`media.uploaded_at DESC, media.id DESC`,
      PAGE + 1
    );
    const ids = idRows.map(row => row.id);

    if (ids.length === 0) return [];

    const rows = yield* db.select().from(media).where(inArray(media.id, ids));

    return orderedBy(rows, ids, row => row.id);
  });

export const listMedia = (query: MediaQuery, origin: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const search = query.q?.trim().toLowerCase();
    const after = decodeCursor(query.cursor);
    const rows =
      search && searchRun(search)
        ? yield* searchedMediaRows(query, search)
        : yield* db
            .select()
            .from(media)
            .where(
              and(
                search
                  ? sql`(instr(lower(${media.name}), ${search}) > 0 OR instr(lower(${media.alt}), ${search}) > 0 OR instr(lower(${media.caption}), ${search}) > 0)`
                  : undefined,
                inFolder(query.folder),
                query.kind
                  ? like(media.type, KIND_TYPES[query.kind])
                  : undefined,
                after
                  ? or(
                      lt(media.uploadedAt, after.at),
                      and(
                        eq(media.uploadedAt, after.at),
                        lt(media.id, after.id)
                      )
                    )
                  : undefined
              )
            )
            .orderBy(desc(media.uploadedAt), desc(media.id))
            .limit(PAGE + 1);
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);

    return new MediaPage({
      items: page.map(row => itemOf(row, origin)),
      nextCursor:
        rows.length > PAGE && last ? `${last.uploadedAt}|${last.id}` : null
    });
  });

export const removeMedia = <A>(id: string, _proof: CanEditFiles<A>) =>
  Effect.gen(function* () {
    const [row] = yield* (yield* Database)
      .delete(media)
      .where(eq(media.id, id))
      .returning();

    if (row === undefined) return yield* new MediaNotFound({ id });

    yield* (yield* MediaStore).remove(id);

    return null;
  });
