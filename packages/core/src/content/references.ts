// Entries whose relations point to an entry: the other direction of a
// relation. No table keeps them; the models say which fields point where,
// and SQLite's json_each finds the slug in each entry's stored data, whether
// the field holds one slug or a list.
import type { Named } from '@gdp-ts/core';
import { EntryReference, IndexedReference, type UserId } from '@venda/contract';
import { modelFrom } from '@venda/content';
import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import { DateTime, Effect, Option, Result } from 'effect';
import type { CanBrowseContent } from '../auth/proofs/can-browse-content';
import { Database } from '../database';
import { indexedEntry, visibleEntries } from './admin';
import {
  published,
  requireCollection,
  toPublicEntries,
  untranslated
} from './read';
import { contentCollections, contentEntries } from './schema';
import { decodeJson } from './tables';

interface Pointer {
  readonly collection: string;
  readonly key: string;
}

/** Each collection's relation fields that point to `collection`, in collection order. */
const pointersTo = Effect.fnUntraced(function* (collection: string) {
  const db = yield* Database;
  const rows = yield* db
    .select()
    .from(contentCollections)
    .orderBy(asc(contentCollections.slug));

  return rows.flatMap(row => {
    const model = Option.getOrUndefined(
      Option.flatMap(decodeJson(row.modelJson), json =>
        Result.getSuccess(modelFrom(json))
      )
    );

    return Object.entries(model?.fields ?? {}).flatMap(([key, field]) =>
      field.type === 'relation' && field.to === collection
        ? [{ collection: row.slug, key } satisfies Pointer]
        : []
    );
  });
});

// Field keys are letters, digits and underscores, so the path needs no quoting.
const pointsTo = (key: string, slug: string) =>
  sql`EXISTS (SELECT 1 FROM json_each(${contentEntries.dataJson}, ${`$.${key}`}) WHERE value = ${slug})`;

/** The index rows of each pointing field that name `slug`, under `scope`. */
const pointingRows = Effect.fnUntraced(function* (
  collection: string,
  slug: string,
  scope: (pointer: Pointer) => SQL | undefined
) {
  yield* requireCollection(collection);

  const db = yield* Database;
  const pointers = yield* pointersTo(collection);

  return yield* Effect.forEach(pointers, pointer =>
    Effect.map(
      db
        .select()
        .from(contentEntries)
        .where(
          and(
            eq(contentEntries.collection, pointer.collection),
            scope(pointer),
            pointsTo(pointer.key, slug)
          )
        )
        .orderBy(asc(contentEntries.slug)),
      rows => rows.map(row => ({ key: pointer.key, row }))
    )
  ).pipe(Effect.map(found => found.flat()));
});

/** Published entries that point to a published or unpublished entry, for sites. */
export const listReferences = Effect.fnUntraced(function* (
  collection: string,
  slug: string
) {
  const now = DateTime.formatIso(yield* DateTime.now);
  const rows = yield* pointingRows(collection, slug, pointer =>
    and(published(pointer.collection, now), untranslated)
  );

  const entries = yield* toPublicEntries(rows.map(({ row }) => row));

  return entries.map(
    (entry, at) => new EntryReference({ field: rows[at]?.key ?? '', entry })
  );
});

/** Entries the person may see that point to an entry, drafts included. */
export const listIndexedReferences = <U>(
  user: Named<U, UserId>,
  collection: string,
  slug: string,
  access: CanBrowseContent<U>
) =>
  Effect.gen(function* () {
    const now = DateTime.formatIso(yield* DateTime.now);
    const rows = yield* pointingRows(collection, slug, () =>
      visibleEntries(user, access, now)
    );

    return rows.map(
      ({ key, row }) =>
        new IndexedReference({
          field: key,
          entry: indexedEntry(row, now, false)
        })
    );
  });
