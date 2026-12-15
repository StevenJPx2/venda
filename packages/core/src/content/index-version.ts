// What a write read beyond its own files, and the guards that hold it to
// that reading. Scoped to the collections read (their entry files and
// model), so an unrelated write elsewhere never refuses this one and a
// refusal here means the read state really moved: the caller retries from
// a fresh reading, and answers WriteBusy if content keeps moving.
import { and, asc, like, ne } from 'drizzle-orm';
import { Effect, Option, Schema } from 'effect';
import { Database, type SqlWrite } from '../database';
import { contentFiles } from './schema';
import { modelJsonOf } from './tables';

export class IndexChanged extends Schema.TaggedError<IndexChanged>()(
  'IndexChanged',
  { path: Schema.String, sha: Schema.NullOr(Schema.String) }
) {}

/**
 * One collection as read: its entry files fingerprint (path:sha, in path
 * order) and its model's JSON as indexed (null when none is indexed).
 * guardModel is false only when the write carries the collection's new
 * model itself, so the model guard would hold against the wrong model.
 */
export interface Scope {
  readonly collection: string;
  readonly fingerprint: string;
  readonly modelJson: string | null;
  readonly guardModel: boolean;
}

const entriesWhere = (collection: string) =>
  and(
    like(contentFiles.path, collection + '/%'),
    ne(contentFiles.path, collection + '/config.ts')
  );

/** The collection's entry files as stored now read as one fingerprint. */
export const fingerprintOf = (collection: string) =>
  Effect.flatMap(Database, db =>
    db
      .select({ path: contentFiles.path, sha: contentFiles.sha })
      .from(contentFiles)
      .where(entriesWhere(collection))
      .orderBy(asc(contentFiles.path))
  ).pipe(
    Effect.map(rows => rows.map(row => row.path + ':' + row.sha).join(','))
  );

/** A guard holding while the collection's entry files are as read. */
export const fingerprintGuard = (scope: Scope): SqlWrite => ({
  sql: `INSERT INTO content_guard (ok) SELECT (SELECT IFNULL(group_concat(part, ','), '') FROM (SELECT path || ':' || sha AS part FROM content_files WHERE path LIKE ? AND path <> ? ORDER BY path)) IS ?`,
  params: [
    scope.collection + '/%',
    scope.collection + '/config.ts',
    scope.fingerprint
  ]
});

/** A guard holding while the index still has the model that was read. */
export const modelGuard = (
  collection: string,
  json: string | null
): SqlWrite => ({
  sql: 'INSERT INTO content_guard (ok) SELECT (SELECT model_json FROM content_collections WHERE slug = ?) IS ?',
  params: [collection, json]
});

/** The collection whose read state moved since `scope` was taken, if any. */
export const scopeMoved = (scopes: ReadonlyArray<Scope>) =>
  Effect.gen(function* () {
    for (const scope of scopes) {
      const fingerprint = yield* fingerprintOf(scope.collection);

      if (fingerprint !== scope.fingerprint) return scope.collection;

      if (scope.guardModel) {
        const json = yield* modelJsonOf(scope.collection);

        if (Option.getOrNull(json) !== scope.modelJson) return scope.collection;
      }
    }

    return undefined;
  });
