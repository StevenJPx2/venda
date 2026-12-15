// The admin's reads over the index: collections, entries, search and
// content problems.
import type { Named } from '@gdp-ts/core';
import {
  CollectionNotFound,
  CollectionSummary,
  ContentProblem,
  EntryNotFound,
  EntryPage,
  IndexedEntry,
  SEARCH_LIMIT,
  type UserId
} from '@venda/contract';
import { modelFrom } from '@venda/content';
import { and, asc, eq, gt, inArray, or, sql, type SQL } from 'drizzle-orm';
import { DateTime, Effect, Result, Schema } from 'effect';
import type { CanBrowseContent } from '../auth/proofs/can-browse-content';
import type { IsAdministrator } from '../auth/proofs/is-administrator';
import { Database } from '../database';
import {
  contentCollections,
  contentEntries,
  contentProblems,
  contentWork
} from './schema';
import { changedSlugs, newEntries, newEntryOf } from './admin-copies';
import { collectionField } from './fields';
import {
  pageCursor,
  encodeCursor,
  PAGE_SIZE,
  type EntryCursor
} from './page-cursor';
import { ftsParts, orderedBy, searchRows, searchRun } from '../search-text';
import { live, untranslated } from './read';
import { hasCollection } from './tables';

const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

const decodeData = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
);

export const listCollections = <U>(_access: CanBrowseContent<U>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* db
      .select()
      .from(contentCollections)
      .orderBy(asc(contentCollections.slug));

    return rows.map(row => {
      const model = Result.getOrThrow(modelFrom(decodeJson(row.modelJson)));

      return new CollectionSummary({
        slug: row.slug,
        name: model.name,
        description: model.description ?? null,
        kind: model.kind,
        view: model.view ?? null,
        editor: model.editor ?? null,
        titleField: model.titleField ?? null,
        bodyField: model.bodyField ?? null,
        previewUrl: model.previewUrl ?? null,
        path: model.path ?? null,
        fields: Object.entries(model.fields).map(([key, field]) =>
          collectionField(key, field)
        )
      });
    });
  });

export interface EntryQuery {
  readonly cursor?: string | undefined;
  readonly q?: string | undefined;
}

function stateOf(row: typeof contentEntries.$inferSelect, now: string) {
  if (row.draft) return 'draft';
  if (row.unpublishAt !== null && row.unpublishAt <= now) return 'ended';

  return row.publishedAt !== null && row.publishedAt > now
    ? 'future'
    : 'published';
}

export const indexedEntry = (
  row: typeof contentEntries.$inferSelect,
  now: string,
  changed: boolean
) =>
  new IndexedEntry({
    collection: row.collection,
    slug: row.slug,
    state: stateOf(row, now),
    copy: changed ? 'changes' : 'none',
    publishedAt: row.publishedAt,
    unpublishAt: row.unpublishAt,
    data: decodeData(row.dataJson)
  });

export const visibleEntries = <U>(
  user: Named<U, UserId>,
  access: CanBrowseContent<U>,
  now: string
) =>
  access.kind === 'CanReadAllContent'
    ? undefined
    : or(
        live(now),
        sql`EXISTS (SELECT 1 FROM ${contentWork} WHERE ${contentWork.collection} = ${contentEntries.collection}
        AND ${contentWork.slug} = ${contentEntries.slug} AND ${contentWork.ownerId} = ${user.value})`
      );

/** The collection and visibility scope shared by list and single-entry reads. */
const collectionScope = <U>(
  user: Named<U, UserId>,
  collection: string,
  access: CanBrowseContent<U>
) =>
  Effect.gen(function* () {
    if (!(yield* hasCollection(collection)))
      return yield* new CollectionNotFound({ collection });

    const db = yield* Database;
    const now = DateTime.formatIso(yield* DateTime.now);
    const filter = and(
      eq(contentEntries.collection, collection),
      visibleEntries(user, access, now)
    );

    return { db, now, filter, visible: visibleEntries(user, access, now) };
  });

// Entries after the cursor in (sort key, slug) order. A cursor that does not
// decode starts from the top: it can only have been tampered with.
const after = (cursor: EntryCursor | undefined) =>
  cursor?.phase === 'files'
    ? or(
        gt(contentEntries.sortKey, cursor.key),
        and(
          eq(contentEntries.sortKey, cursor.key),
          gt(contentEntries.slug, cursor.slug)
        )
      )
    : undefined;

const searchFiles = (search: string | undefined) =>
  search
    ? or(
        sql`instr(lower(${contentEntries.slug}), ${search}) > 0`,
        sql`instr(lower(${contentEntries.dataJson}), ${search}) > 0`
      )
    : undefined;

interface PairRow {
  readonly collection: string;
  readonly slug: string;
}

type EntryRow = typeof contentEntries.$inferSelect;

/**
 * Entries matching `search` through the entries search index, in the
 * order `orderBy` asks: one collection's list order, or every
 * collection's when `collection` is undefined. The index answers by the
 * search's longest run and the full term is checked on its candidates
 * (search-text.ts); translations appear only in the every-collection read,
 * as the plain scan finds them.
 */
const ftsEntryPairs = (
  collection: string | undefined,
  search: string,
  visible: SQL | undefined,
  cursor: EntryCursor | undefined,
  orderBy: SQL,
  limit: number
) =>
  Effect.gen(function* () {
    const verify = searchFiles(search);

    if (!verify) return [];

    const parts = ftsParts('content_entries_search', search, verify);

    if (collection) {
      parts.push(sql`content_entries.collection = ${collection}`);
      parts.push(sql`instr(content_entries.slug, '.') = 0`);
    }

    if (visible) parts.push(visible);
    if (cursor?.phase === 'files')
      parts.push(
        sql`(content_entries.sort_key > ${cursor.key} OR (content_entries.sort_key = ${cursor.key} AND content_entries.slug > ${cursor.slug}))`
      );

    return yield* searchRows<PairRow>(
      sql`content_entries.collection AS collection, content_entries.slug AS slug`,
      sql`content_entries_search JOIN content_entries ON content_entries.rowid = content_entries_search.rowid`,
      parts,
      orderBy,
      limit
    );
  });

const LIST_ORDER = sql`content_entries.sort_key ASC, content_entries.slug ASC`;
const EVERY_ORDER = sql`content_entries.collection ASC, content_entries.sort_key ASC, content_entries.slug ASC`;

/** Whether any indexed file matches the scoped search, index or scan. */
const anyFileMatch = (
  collection: string,
  indexed: string | undefined,
  visible: SQL | undefined,
  scoped: SQL | undefined
) =>
  Effect.gen(function* () {
    if (indexed)
      return (
        (yield* ftsEntryPairs(
          collection,
          indexed,
          visible,
          undefined,
          LIST_ORDER,
          1
        )).length > 0
      );

    const [file] = yield* (yield* Database)
      .select({ slug: contentEntries.slug })
      .from(contentEntries)
      .where(scoped)
      .limit(1);

    return Boolean(file);
  });

/** One page of indexed files: through the search index when asked. */
const filePageRows = (
  collection: string,
  indexed: string | undefined,
  visible: SQL | undefined,
  scoped: SQL | undefined,
  cursor: EntryCursor | undefined
) =>
  Effect.gen(function* () {
    if (indexed) {
      const pairs = yield* ftsEntryPairs(
        collection,
        indexed,
        visible,
        cursor,
        LIST_ORDER,
        PAGE_SIZE + 1
      );
      const rows = yield* entriesBySlugs(
        collection,
        pairs.map(pair => pair.slug)
      );

      return rows;
    }

    return yield* (yield* Database)
      .select()
      .from(contentEntries)
      .where(and(scoped, after(cursor)))
      .orderBy(asc(contentEntries.sortKey), asc(contentEntries.slug))
      .limit(PAGE_SIZE + 1);
  });

/** Indexed entries by slug within their collection, in the slugs' order. */
const entriesBySlugs = (collection: string, slugs: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    if (slugs.length === 0) return [];

    const rows = yield* (yield* Database)
      .select()
      .from(contentEntries)
      .where(
        and(
          eq(contentEntries.collection, collection),
          inArray(contentEntries.slug, [...slugs])
        )
      );

    return orderedBy(rows, slugs, row => row.slug);
  });

/** Indexed entries for these pairs, in the pairs' order. */
const entriesByPairs = (pairs: ReadonlyArray<PairRow>) =>
  Effect.gen(function* () {
    if (pairs.length === 0) return [];

    const db = yield* Database;
    const found = new Map<string, EntryRow>();

    for (const collection of new Set(pairs.map(pair => pair.collection))) {
      const slugs = pairs.flatMap(pair =>
        pair.collection === collection ? [pair.slug] : []
      );
      const rows = yield* db
        .select()
        .from(contentEntries)
        .where(
          and(
            eq(contentEntries.collection, collection),
            inArray(contentEntries.slug, slugs)
          )
        );

      for (const row of rows) found.set(`${row.collection}/${row.slug}`, row);
    }

    return pairs.flatMap(
      pair => found.get(`${pair.collection}/${pair.slug}`) ?? []
    );
  });

/**
 * Bounded, cursor-paged reads in the order the collection's kind reads best
 * (order.ts). The proof's kind selects what is visible.
 */
export const listIndexedEntries = <U>(
  user: Named<U, UserId>,
  collection: string,
  query: EntryQuery,
  access: CanBrowseContent<U>
) =>
  Effect.gen(function* () {
    const { now, filter, visible } = yield* collectionScope(
      user,
      collection,
      access
    );
    // instr treats the search literally, including SQL wildcard characters.
    const search = query.q?.trim().toLowerCase();
    const cursor = pageCursor(query.cursor);
    // Translations open from their entry's language menu, not the list.
    const scoped = and(filter, searchFiles(search), untranslated);
    // A search with a usable run reads candidates from the search index;
    // shorter ones keep the substring scan over this collection only.
    const indexed = search && searchRun(search) ? search : undefined;

    if (cursor?.phase !== 'files') {
      const hasFiles = yield* anyFileMatch(
        collection,
        indexed,
        visible,
        scoped
      );
      const fresh = yield* newEntries(
        user,
        collection,
        search,
        access,
        cursor,
        hasFiles
      );

      if (fresh.items.length) return fresh;
    }

    const rows = yield* filePageRows(
      collection,
      indexed,
      visible,
      scoped,
      cursor
    );
    const page = rows.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    const changed = yield* changedSlugs(
      collection,
      page.map(row => row.slug)
    );

    return new EntryPage({
      items: page.map(row => indexedEntry(row, now, changed.has(row.slug))),
      nextCursor:
        rows.length > PAGE_SIZE && last
          ? encodeCursor({ phase: 'files', key: last.sortKey, slug: last.slug })
          : null
    });
  });

/**
 * Every collection's entries that match, as a collection's own search finds
 * them, in collection then list order: at most SEARCH_LIMIT.
 */
export const searchIndexedEntries = <U>(
  user: Named<U, UserId>,
  q: string,
  access: CanBrowseContent<U>
) =>
  Effect.gen(function* () {
    const search = q.trim().toLowerCase();

    if (!search) return [];

    const db = yield* Database;
    const now = DateTime.formatIso(yield* DateTime.now);
    const visible = visibleEntries(user, access, now);
    const rows = searchRun(search)
      ? yield* entriesByPairs(
          yield* ftsEntryPairs(
            undefined,
            search,
            visible,
            undefined,
            EVERY_ORDER,
            SEARCH_LIMIT
          )
        )
      : yield* db
          .select()
          .from(contentEntries)
          .where(and(visible, searchFiles(search)))
          .orderBy(
            asc(contentEntries.collection),
            asc(contentEntries.sortKey),
            asc(contentEntries.slug)
          )
          .limit(SEARCH_LIMIT);
    const changed = new Set<string>();

    for (const collection of new Set(rows.map(row => row.collection))) {
      const slugs = rows.flatMap(row =>
        row.collection === collection ? [row.slug] : []
      );

      for (const slug of yield* changedSlugs(collection, slugs))
        changed.add(`${collection}/${slug}`);
    }

    return rows.map(row =>
      indexedEntry(row, now, changed.has(`${row.collection}/${row.slug}`))
    );
  });

export const getIndexedEntry = <U>(
  user: Named<U, UserId>,
  collection: string,
  slug: string,
  access: CanBrowseContent<U>
) =>
  Effect.gen(function* () {
    const { db, now, filter } = yield* collectionScope(
      user,
      collection,
      access
    );
    const [row] = yield* db
      .select()
      .from(contentEntries)
      .where(and(filter, eq(contentEntries.slug, slug)));

    if (row !== undefined) {
      const changed = yield* changedSlugs(collection, [slug]);

      return indexedEntry(row, now, changed.has(slug));
    }

    const fresh = yield* newEntryOf(user, collection, slug, access);

    if (fresh === undefined)
      return yield* new EntryNotFound({ collection, slug });

    return fresh;
  });

export const listContentProblems = <A>(_admin: IsAdministrator<A>) =>
  Effect.gen(function* () {
    const db = yield* Database;

    return (yield* db
      .select()
      .from(contentProblems)
      .orderBy(asc(contentProblems.path))).map(row => new ContentProblem(row));
  });
