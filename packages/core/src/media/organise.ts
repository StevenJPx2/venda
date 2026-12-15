// Keeping the library in order: a file's words (alt text, caption), its
// folder and focal point, folders with their counts, and moving or deleting
// several files at once.
import { MediaFolder, type MediaFocus } from '@venda/contract';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import type { CanBrowseContent } from '../auth/proofs/can-browse-content';
import type { CanEditFiles } from '../auth/proofs/can-edit-files';
import { Database } from '../database';
import { folderOf } from './folder';
import { foundItem } from './media';
import { media } from './schema';
import { MediaStore } from './store';

export interface MediaChanges {
  readonly alt?: string | undefined;
  readonly caption?: string | undefined;
  readonly folder?: string | undefined;
  readonly focus?: typeof MediaFocus.Type | null | undefined;
}

/** The columns the changes set; those not given stay as they are. */
const columnsOf = (changes: MediaChanges) =>
  Effect.gen(function* () {
    const set: Partial<typeof media.$inferInsert> = {};

    if (changes.alt !== undefined) set.alt = changes.alt.trim().slice(0, 500);

    if (changes.caption !== undefined)
      set.caption = changes.caption.trim().slice(0, 1000);

    if (changes.folder !== undefined)
      set.folder = yield* folderOf(changes.folder);

    if (changes.focus !== undefined) {
      set.focusX = changes.focus?.x ?? null;
      set.focusY = changes.focus?.y ?? null;
    }

    return set;
  });

export const updateMedia = <A>(
  id: string,
  changes: MediaChanges,
  origin: string,
  _proof: CanEditFiles<A>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const set = yield* columnsOf(changes);
    const [row] =
      Object.keys(set).length === 0
        ? yield* db.select().from(media).where(eq(media.id, id))
        : yield* db.update(media).set(set).where(eq(media.id, id)).returning();

    return yield* foundItem(id, row, origin);
  });

// D1 binds at most 100 parameters to a query.
const IDS_PER_QUERY = 90;

const chunks = (ids: ReadonlyArray<string>) =>
  Array.from({ length: Math.ceil(ids.length / IDS_PER_QUERY) }, (_, at) =>
    ids.slice(at * IDS_PER_QUERY, (at + 1) * IDS_PER_QUERY)
  );

/** Moves files to a folder, or deletes them; returns how many it changed. */
export const bulkMedia = <A>(
  input: {
    readonly ids: ReadonlyArray<string>;
    readonly action: 'move' | 'delete';
    readonly folder?: string | undefined;
  },
  _proof: CanEditFiles<A>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const ids = [...new Set(input.ids)];
    let changed = 0;

    if (input.action === 'move') {
      const folder = yield* folderOf(input.folder ?? '');

      for (const chunk of chunks(ids)) {
        const rows = yield* db
          .update(media)
          .set({ folder })
          .where(inArray(media.id, chunk))
          .returning({ id: media.id });

        changed += rows.length;
      }

      return { changed };
    }

    const store = yield* MediaStore;

    for (const chunk of chunks(ids)) {
      const rows = yield* db
        .delete(media)
        .where(inArray(media.id, chunk))
        .returning({ id: media.id });

      yield* Effect.forEach(rows, row => store.remove(row.id));
      changed += rows.length;
    }

    return { changed };
  });

/** Every folder that holds files, with how many are directly in it. */
export const listFolders = <A>(_proof: CanBrowseContent<A>) =>
  Effect.gen(function* () {
    const rows = yield* (yield* Database)
      .select({ name: media.folder, count: sql<number>`count(*)` })
      .from(media)
      .where(sql`${media.folder} <> ''`)
      .groupBy(media.folder)
      .orderBy(asc(media.folder));

    return rows.map(
      row => new MediaFolder({ name: row.name, count: row.count })
    );
  });
