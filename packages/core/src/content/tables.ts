// Reads of the content index (schema.ts), and the statements that change it.
// A write gathers them into its one batch (files.ts), so these build SQL
// rather than run it.
import {
  modelFrom,
  unpublishAtOf,
  type CollectionModel,
  type Entry
} from '@venda/content';
import { and, eq, like, ne, sql } from 'drizzle-orm';
import { DateTime, Effect, Option, Result, Schema } from 'effect';
import { contentCollections, contentEntries, contentProblems } from './schema';
import { sortKey } from './order';
import { Database, type DrizzleDatabase, type SqlWrite } from '../database';

interface Statement {
  toSQL(): SqlWrite;
}

/** Statements built against the index, not yet run. */
const writes = (build: (db: DrizzleDatabase) => ReadonlyArray<Statement>) =>
  Effect.map(Database, db => build(db).map(each => each.toSQL()));

/** JSON the index stored, read back. */
export const decodeJson = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Json)
);

export const recordProblem = (
  path: string,
  message: string,
  line: number | undefined
) =>
  writes(db => {
    const problem = { message, line: line ?? null };

    return [
      db
        .insert(contentProblems)
        .values({ path, ...problem })
        .onConflictDoUpdate({ target: contentProblems.path, set: problem })
    ];
  });

export const clearProblem = (path: string) =>
  writes(db => [
    db.delete(contentProblems).where(eq(contentProblems.path, path))
  ]);

/** A collection's model as last indexed, and its stored JSON, if its config was valid. */
export const indexedModel = (collection: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db
      .select({ modelJson: contentCollections.modelJson })
      .from(contentCollections)
      .where(eq(contentCollections.slug, collection));

    return Option.flatMap(Option.fromNullishOr(row), ({ modelJson }) =>
      Option.map(
        Option.flatMap(decodeJson(modelJson), json =>
          Result.getSuccess(modelFrom(json))
        ),
        model => ({ model, json: modelJson })
      )
    );
  });

/** A collection's model as last indexed, if its config was valid. */
export const modelOf = (collection: string) =>
  Effect.map(
    indexedModel(collection),
    Option.map(found => found.model)
  );

/** A condition that holds while the index still has the collection's model as `json`. */
export const sameModel = (collection: string, json: string) =>
  sql`(SELECT model_json FROM content_collections WHERE slug = ${collection}) IS ${json}`;

export const hasCollection = (collection: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db
      .select({ slug: contentCollections.slug })
      .from(contentCollections)
      .where(eq(contentCollections.slug, collection));

    return row !== undefined;
  });

export const saveCollection = (
  slug: string,
  path: string,
  model: CollectionModel
) =>
  writes(db => {
    const values = { path, modelJson: JSON.stringify(model) };

    return [
      db
        .insert(contentCollections)
        .values({ slug, ...values })
        .onConflictDoUpdate({ target: contentCollections.slug, set: values })
    ];
  });

/**
 * Takes a collection, its entries and their problems out of the index; a
 * write that changes its config indexes them all again.
 */
export const dropCollection = (slug: string) =>
  writes(db => [
    db.delete(contentCollections).where(eq(contentCollections.slug, slug)),
    db.delete(contentEntries).where(eq(contentEntries.collection, slug)),
    db
      .delete(contentProblems)
      .where(
        and(
          like(contentProblems.path, `${slug}/%`),
          ne(contentProblems.path, `${slug}/config.ts`)
        )
      )
  ]);

export const dropEntry = (path: string) =>
  writes(db => [
    db.delete(contentEntries).where(eq(contentEntries.path, path))
  ]);

/** The other file already using an entry's slug, if any (`a.md` and `a.mdx`). */
export const slugOwner = (collection: string, slug: string, path: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const others = and(
      eq(contentEntries.collection, collection),
      eq(contentEntries.slug, slug),
      ne(contentEntries.path, path)
    );
    const [row] = yield* db
      .select({ path: contentEntries.path })
      .from(contentEntries)
      .where(others);

    return Option.map(Option.fromNullishOr(row), each => each.path);
  });

/** `publishedAt` in UTC, so the index can compare it as text. */
const utc = (value: string | undefined) =>
  Option.getOrNull(
    Option.map(
      Option.flatMap(Option.fromNullishOr(value), text => DateTime.make(text)),
      DateTime.formatIso
    )
  );

export const saveEntry = (
  path: string,
  sha: string,
  entry: Entry,
  model: CollectionModel
) =>
  writes(db => {
    const publishedAt = utc(entry.publishedAt);
    const values = {
      slug: entry.slug,
      draft: entry.draft,
      publishedAt,
      unpublishAt: utc(unpublishAtOf(entry)),
      dataJson: JSON.stringify(entry.data),
      sha,
      sortKey: sortKey(model, entry, publishedAt)
    };

    return [
      db
        .insert(contentEntries)
        .values({ collection: entry.collection, path, ...values })
        .onConflictDoUpdate({ target: contentEntries.path, set: values })
    ];
  });
