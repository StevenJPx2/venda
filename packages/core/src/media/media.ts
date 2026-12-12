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
  type UserId
} from '@venda/contract';
import { and, desc, eq, lt, or, sql } from 'drizzle-orm';
import { DateTime, Effect, Option } from 'effect';
import { randomSecret } from '../auth/crypto';
import type { CanEditFiles } from '../auth/proofs/can-edit-files';
import { Database } from '../database';
import { media } from './schema';
import { MediaStore } from './store';

const PAGE = 60;

type Row = typeof media.$inferSelect;

/** A file's name as its URL's last segment: letters, digits, dots and dashes. */
const safeName = (name: string) =>
  name
    .normalize('NFKD')
    .replaceAll(/[^\w.-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 120) || 'file';

const itemOf = (row: Row, origin: string) =>
  new MediaItem({
    id: row.id,
    name: row.name,
    type: row.type,
    size: row.size,
    alt: row.alt,
    url: `${origin}/api/media/${row.id}/${encodeURIComponent(row.name)}`,
    uploadedAt: row.uploadedAt
  });

export const uploadMedia = <A>(
  user: Named<A, UserId>,
  file: {
    readonly name: string;
    readonly type: string;
    readonly bytes: Uint8Array;
  },
  origin: string
) =>
  Effect.gen(function* () {
    if (file.bytes.byteLength === 0)
      return yield* new InvalidMedia({ message: 'The file is empty' });

    if (file.bytes.byteLength > MAX_MEDIA_BYTES)
      return yield* new InvalidMedia({ message: 'Files can be at most 25 MB' });

    if (!MEDIA_TYPE.test(file.type))
      return yield* new InvalidMedia({
        message: 'Only images, PDFs, audio and video can be uploaded'
      });

    // 16 characters of the 43 a secret has: enough to never repeat.
    const id = (yield* randomSecret).slice(0, 16);
    const row: Row = {
      id,
      name: safeName(file.name),
      type: file.type,
      size: file.bytes.byteLength,
      alt: '',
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

export const listMedia = (
  query: {
    readonly q?: string | undefined;
    readonly cursor?: string | undefined;
  },
  origin: string
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const search = query.q?.trim().toLowerCase();
    const after = decodeCursor(query.cursor);
    const rows = yield* db
      .select()
      .from(media)
      .where(
        and(
          search ? sql`instr(lower(${media.name}), ${search}) > 0` : undefined,
          after
            ? or(
                lt(media.uploadedAt, after.at),
                and(eq(media.uploadedAt, after.at), lt(media.id, after.id))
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

export const updateMedia = <A>(
  id: string,
  alt: string,
  origin: string,
  _proof: CanEditFiles<A>
) =>
  Effect.gen(function* () {
    const [row] = yield* (yield* Database)
      .update(media)
      .set({ alt: alt.trim().slice(0, 500) })
      .where(eq(media.id, id))
      .returning();

    if (row === undefined) return yield* new MediaNotFound({ id });

    return itemOf(row, origin);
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

/** A file's bytes and type for the public URL, if it is listed. */
export const readMedia = (id: string) =>
  Effect.gen(function* () {
    const [row] = yield* (yield* Database)
      .select()
      .from(media)
      .where(eq(media.id, id));

    if (row === undefined) return Option.none();

    const bytes = yield* (yield* MediaStore).get(id);

    return Option.map(bytes, data => ({ bytes: data, type: row.type }));
  });
