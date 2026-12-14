// New bytes for a file under the same id and address, so every entry that
// uses it shows the new one. The bytes are written before the row, as on
// upload; the version the row gains changes the served file's ETag.
import { eq, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import type { CanEditFiles } from '../auth/proofs/can-edit-files';
import { Database } from '../database';
import { checkFile, foundItem, requireListed, sizeOf } from './media';
import { media } from './schema';
import { MediaStore } from './store';

export const replaceMedia = <A>(
  id: string,
  file: { readonly type: string; readonly bytes: Uint8Array },
  origin: string,
  _proof: CanEditFiles<A>
) =>
  Effect.gen(function* () {
    yield* checkFile(file.type, file.bytes);
    yield* requireListed(id);
    const store = yield* MediaStore;

    yield* store.put(id, file.bytes);
    yield* store.removeVariants(id);

    const [row] = yield* (yield* Database)
      .update(media)
      .set({
        type: file.type,
        size: file.bytes.byteLength,
        ...(yield* sizeOf(file.type, file.bytes)),
        version: sql`${media.version} + 1`
      })
      .where(eq(media.id, id))
      .returning();

    return yield* foundItem(id, row, origin);
  });
