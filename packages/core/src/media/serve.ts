// A file for its public address: the original, or with `?w=&h=&format=&q=`
// a version of an image, falling back to the original when none can be made.
import { eq } from 'drizzle-orm';
import { Effect, Option } from 'effect';
import { Database } from '../database';
import { TRANSFORMABLE } from './images';
import { media } from './schema';
import { MediaStore } from './store';
import { specOf, variantBytes, variantOf } from './variants';

export interface ServedFile {
  readonly bytes: Uint8Array;
  readonly type: string;
  /** Changes with each replacement and differs for each version. */
  readonly etag: string;
}

export const readMedia = (id: string, query = new URLSearchParams()) =>
  Effect.gen(function* () {
    const [row] = yield* (yield* Database)
      .select()
      .from(media)
      .where(eq(media.id, id));

    if (row === undefined) return Option.none<ServedFile>();

    const original = yield* (yield* MediaStore).get(id);

    if (Option.isNone(original)) return Option.none<ServedFile>();

    const focus =
      row.focusX === null || row.focusY === null
        ? null
        : { x: row.focusX, y: row.focusY };
    const variant = TRANSFORMABLE.test(row.type)
      ? variantOf(query, focus)
      : undefined;
    const made = variant
      ? yield* variantBytes(row, original.value, variant)
      : Option.none();

    return Option.some<ServedFile>(
      variant && Option.isSome(made)
        ? {
            bytes: made.value,
            type: `image/${variant.format}`,
            etag: `"${row.id}.${row.version}.${specOf(variant)}"`
          }
        : {
            bytes: original.value,
            type: row.type,
            etag: `"${row.id}.${row.version}"`
          }
    );
  });
