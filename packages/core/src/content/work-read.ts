// Operational entry records persist even when there is no pending edit. This
// preserves both ownership and monotonic revisions across publish/discard.
import {
  CollectionNotFound,
  EntryNotFound,
  EntryTrashed,
  InvalidContent,
  WorkingCopy,
  WriteBusy,
  UserId,
  type EntryRef
} from '@venda/contract';
import { readEntry, unpublishAtOf, type CollectionModel } from '@venda/content';
import { and, eq } from 'drizzle-orm';
import { Effect, Option, Schema } from 'effect';
import { AtomicWrites, Database } from '../database';
import { currentShas, fileAt } from './files';
import { contentEntries, contentWork, contentProblems } from './schema';
import { indexedModel, modelOf, sameModel } from './tables';

export type WorkRow = typeof contentWork.$inferSelect;

export const dataFrom = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
);

const userIdFrom = Schema.decodeUnknownSync(Schema.NullOr(UserId));

export const workKey = (ref: Pick<EntryRef, 'collection' | 'slug'>) =>
  and(
    eq(contentWork.collection, ref.collection),
    eq(contentWork.slug, ref.slug)
  );

/** A collection's indexed model and its stored JSON, or CollectionNotFound. */
const indexedOrMissing = (collection: string) =>
  Effect.flatMap(indexedModel(collection), found =>
    Option.match(found, {
      onNone: () => Effect.fail(new CollectionNotFound({ collection })),
      onSome: Effect.succeed
    })
  );

export const modelFor = (ref: EntryRef) =>
  Effect.gen(function* () {
    const model = yield* modelOf(ref.collection);

    if (Option.isNone(model))
      return yield* new CollectionNotFound({ collection: ref.collection });

    return model.value;
  });

export const currentSha = (path: string) =>
  Effect.map(currentShas([path]), shas => shas.get(path) ?? null);

/** The file as a copy starts from it under `model`: its fields, and the SHA it was read at. */
const snapshotWith = (model: CollectionModel, ref: EntryRef, path: string) =>
  Effect.gen(function* () {
    const found = yield* fileAt(path);

    if (Option.isNone(found)) return yield* new EntryNotFound(ref);

    const entry = yield* readEntry(model, path, found.value.text).pipe(
      Effect.mapError(error => new InvalidContent({ message: error.message }))
    );

    return {
      baseSha: found.value.sha,
      dataJson: JSON.stringify(entry.data),
      extraJson: JSON.stringify(entry.extra),
      publishedAt: entry.publishedAt ?? null
    };
  });

/**
 * The file as a copy starts from it, and a condition for the update that
 * stores it: the model it was read with must still be the index's.
 */
export const snapshot = (ref: EntryRef, path: string) =>
  Effect.gen(function* () {
    const indexed = yield* indexedOrMissing(ref.collection);

    return {
      file: yield* snapshotWith(indexed.model, ref, path),
      sameModel: sameModel(ref.collection, indexed.json)
    };
  });

export const workOf = (ref: EntryRef) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db.select().from(contentWork).where(workKey(ref));

    return row;
  });

/**
 * A record read from the file, stored only while the index still has the
 * model it was read with: a model change rewrites every record it finds,
 * so one read under the old model must not appear after it.
 */
const openFromFile = (ref: EntryRef, path: string) =>
  Effect.gen(function* () {
    const indexed = yield* indexedOrMissing(ref.collection);
    const file = yield* snapshotWith(indexed.model, ref, path);
    const atomic = yield* AtomicWrites;

    yield* atomic.run([
      {
        sql: `INSERT INTO content_work (collection, slug, path, base_sha, data_json, extra_json, published_at)
          SELECT ?, ?, ?, ?, ?, ?, ?
          WHERE (SELECT model_json FROM content_collections WHERE slug = ?) IS ?
          ON CONFLICT DO NOTHING`,
        params: [
          ref.collection,
          ref.slug,
          path,
          file.baseSha,
          file.dataJson,
          file.extraJson,
          file.publishedAt,
          ref.collection,
          indexed.json
        ]
      }
    ]);

    return yield* workOf(ref);
  });

/** Initializes an editable file's operational record without marking it dirty. */
export const openWork = (ref: EntryRef) =>
  Effect.gen(function* () {
    yield* modelFor(ref);
    const known = yield* workOf(ref);

    if (known) {
      if (known.status === 'trashed') return yield* new EntryTrashed(ref);

      if (known.baseSha === null && !known.dirty)
        return yield* new EntryNotFound(ref);

      return known;
    }

    const db = yield* Database;
    const [indexed] = yield* db
      .select({ path: contentEntries.path })
      .from(contentEntries)
      .where(
        and(
          eq(contentEntries.collection, ref.collection),
          eq(contentEntries.slug, ref.slug)
        )
      );

    if (!indexed) return yield* new EntryNotFound(ref);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const row = yield* openFromFile(ref, indexed.path);

      if (row) return row;
    }

    // The model kept changing under the reading: nothing was stored, and
    // the caller can simply ask again once it settles.
    return yield* new WriteBusy();
  });

/** A clean record follows outside changes, but every refresh raises its revision. */
export const freshWork = (ref: EntryRef) =>
  Effect.gen(function* () {
    const row = yield* openWork(ref);
    const sha = yield* currentSha(row.path);

    if (row.dirty || sha === row.baseSha || sha === null) return row;

    const { file, sameModel: unchanged } = yield* snapshot(ref, row.path);
    const db = yield* Database;
    const [updated] = yield* db
      .update(contentWork)
      .set({ ...file, revision: row.revision + 1 })
      .where(
        and(
          workKey(ref),
          eq(contentWork.revision, row.revision),
          eq(contentWork.dirty, false),
          unchanged
        )
      )
      .returning();

    return updated ?? (yield* openWork(ref));
  });

export const presentWork = (row: WorkRow, canPublish: boolean) =>
  Effect.gen(function* () {
    const sha = yield* currentSha(row.path);
    const db = yield* Database;
    const [problem] = yield* db
      .select({ message: contentProblems.message })
      .from(contentProblems)
      .where(eq(contentProblems.path, row.path));

    return new WorkingCopy({
      collection: row.collection,
      slug: row.slug,
      revision: row.revision,
      baseSha: row.baseSha,
      data: dataFrom(row.dataJson),
      publishedAt: row.publishedAt,
      unpublishAt: unpublishAtOf({ extra: dataFrom(row.extraJson) }) ?? null,
      dirty: row.dirty,
      changedOutside: sha !== row.baseSha,
      currentSha: sha,
      ownerId: userIdFrom(row.ownerId),
      updatedBy: userIdFrom(row.updatedBy),
      updatedAt: row.updatedAt,
      canPublish,
      indexProblem: problem?.message ?? null
    });
  });
