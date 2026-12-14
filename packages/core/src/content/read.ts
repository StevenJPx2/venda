// The public content API's reads: published entries of file collections, with
// the entries their relations name when `?expand` asks for them.
import {
  CannotExpand,
  CollectionNotFound,
  EntryNotFound,
  PublicEntry,
  type RelatedEntry
} from '@venda/contract';
import type { Json } from '@venda/content';
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { DateTime, Effect, Option, Predicate, Schema } from 'effect';
import { contentEntries } from './schema';
import { Database } from '../database';
import { bodyHtml } from './html';
import { hasCollection, modelOf } from './tables';

const decodeData = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
);

type Related = typeof RelatedEntry.Type;

const relatedEntry = Effect.fnUntraced(function* (
  row: typeof contentEntries.$inferSelect
) {
  // The index wrote this JSON itself; a row that does not decode is a bug.
  const data = yield* Effect.orDie(decodeData(row.dataJson));

  return {
    collection: row.collection,
    slug: row.slug,
    publishedAt: row.publishedAt,
    data,
    html: bodyHtml(data)
  } satisfies Related;
});

export const toPublicEntry = (row: typeof contentEntries.$inferSelect) =>
  Effect.map(relatedEntry(row), entry => new PublicEntry(entry));

// Not a draft, and not dated in the future.
export const published = (collection: string, now: string) =>
  and(
    eq(contentEntries.collection, collection),
    eq(contentEntries.draft, false),
    or(isNull(contentEntries.publishedAt), lte(contentEntries.publishedAt, now))
  );

export const requireCollection = Effect.fnUntraced(function* (
  collection: string
) {
  if (!(yield* hasCollection(collection)))
    return yield* new CollectionNotFound({ collection });
});

interface Expansion {
  readonly key: string;
  readonly to: string;
}

/** The relation fields `expand` names, each with the collection it points to. */
const expansions = Effect.fnUntraced(function* (
  collection: string,
  expand: string | undefined
) {
  const keys = [
    ...new Set((expand ?? '').split(',').flatMap(key => key.trim() || []))
  ];

  if (keys.length === 0) return [];

  const model = Option.getOrUndefined(yield* modelOf(collection));

  return yield* Effect.forEach(keys, key => {
    const field =
      model && Object.hasOwn(model.fields, key) ? model.fields[key] : undefined;

    return field?.type === 'relation'
      ? Effect.succeed<Expansion>({ key, to: field.to })
      : Effect.fail(new CannotExpand({ collection, field: key }));
  });
});

/** The slugs a relation's value names: one, or a list. */
const slugsOf = (value: Json | undefined): string[] => {
  if (Predicate.isString(value)) return [value];

  return Array.isArray(value) ? value.filter(Predicate.isString) : [];
};

// D1 binds at most 100 parameters to a query.
const SLUGS_PER_QUERY = 90;

/** The published entries of `collection` with those slugs, by slug. */
const publishedBySlug = Effect.fnUntraced(function* (
  collection: string,
  slugs: ReadonlyArray<string>,
  now: string
) {
  const db = yield* Database;
  const unique = [...new Set(slugs)];
  const found = new Map<string, Related>();

  for (let at = 0; at < unique.length; at += SLUGS_PER_QUERY) {
    const rows = yield* db
      .select()
      .from(contentEntries)
      .where(
        and(
          published(collection, now),
          inArray(contentEntries.slug, unique.slice(at, at + SLUGS_PER_QUERY))
        )
      );

    for (const row of rows) found.set(row.slug, yield* relatedEntry(row));
  }

  return found;
});

/** The entries with `related` filled for each expansion; one query per field, not per entry. */
const withRelated = Effect.fnUntraced(function* (
  entries: ReadonlyArray<PublicEntry>,
  fields: ReadonlyArray<Expansion>,
  now: string
) {
  if (fields.length === 0) return entries;

  const found = yield* Effect.forEach(fields, field =>
    publishedBySlug(
      field.to,
      entries.flatMap(entry => slugsOf(entry.data[field.key])),
      now
    )
  );

  return entries.map(
    entry =>
      new PublicEntry({
        ...entry,
        related: Object.fromEntries(
          fields.map((field, index) => [
            field.key,
            slugsOf(entry.data[field.key]).flatMap(
              slug => found[index]?.get(slug) ?? []
            )
          ])
        )
      })
  );
});

/** Published entries, newest first; undated ones after, by slug. */
export const listPublished = Effect.fnUntraced(function* (
  collection: string,
  expand?: string
) {
  yield* requireCollection(collection);

  const fields = yield* expansions(collection, expand);
  const db = yield* Database;
  const now = DateTime.formatIso(yield* DateTime.now);
  const newestFirst = [
    sql`${contentEntries.publishedAt} IS NULL`,
    desc(contentEntries.publishedAt),
    asc(contentEntries.slug)
  ];
  const rows = yield* db
    .select()
    .from(contentEntries)
    .where(published(collection, now))
    .orderBy(...newestFirst);

  return yield* withRelated(
    yield* Effect.forEach(rows, toPublicEntry),
    fields,
    now
  );
});

export const getPublished = Effect.fnUntraced(function* (
  collection: string,
  slug: string,
  expand?: string
) {
  yield* requireCollection(collection);

  const fields = yield* expansions(collection, expand);
  const db = yield* Database;
  const now = DateTime.formatIso(yield* DateTime.now);
  const [row] = yield* db
    .select()
    .from(contentEntries)
    .where(and(published(collection, now), eq(contentEntries.slug, slug)));

  if (row === undefined) return yield* new EntryNotFound({ collection, slug });

  const [entry] = yield* withRelated([yield* toPublicEntry(row)], fields, now);

  return entry ?? (yield* toPublicEntry(row));
});
