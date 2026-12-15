// The public content API's reads: published entries of file collections, in
// the site's default language unless `?locale` asks for another, with the
// entries their relations name when `?expand` asks for them.
import {
  CannotExpand,
  CollectionNotFound,
  EntryNotFound,
  PublicEntry,
  UnknownLocale,
  type RelatedEntry
} from '@venda/contract';
import { translationSlug, type Json } from '@venda/content';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql
} from 'drizzle-orm';
import { DateTime, Effect, Option, Predicate, Schema } from 'effect';
import { contentEntries } from './schema';
import { Database } from '../database';
import { bodyHtml } from './html';
import { withBlocks } from './blocks';
import { withMenus } from './menus';
import { withPaths } from './paths';
import { whereCondition } from './where';
import { siteSettings } from './site';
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
    path: null,
    publishedAt: row.publishedAt,
    data,
    html: bodyHtml(data)
  } satisfies Related;
});

/** Rows as public entries, each with its path. */
export const toPublicEntries = Effect.fnUntraced(function* (
  rows: ReadonlyArray<typeof contentEntries.$inferSelect>
) {
  const entries = yield* Effect.forEach(rows, relatedEntry);
  const placed = yield* withPaths(entries, undefined);

  return placed.map(entry => new PublicEntry(entry));
});

// Not a draft, and not dated in the future.
/** Published at `now`: not a draft, its publish date reached, its unpublish date not. */
export const live = (now: string) =>
  and(
    eq(contentEntries.draft, false),
    or(
      isNull(contentEntries.publishedAt),
      lte(contentEntries.publishedAt, now)
    ),
    or(isNull(contentEntries.unpublishAt), gt(contentEntries.unpublishAt, now))
  );

export const published = (collection: string, now: string) =>
  and(eq(contentEntries.collection, collection), live(now));

// An entry in the default language: a translation's slug has its locale after a dot.
export const untranslated = sql`instr(${contentEntries.slug}, '.') = 0`;

export const requireCollection = Effect.fnUntraced(function* (
  collection: string
) {
  if (!(yield* hasCollection(collection)))
    return yield* new CollectionNotFound({ collection });
});

/** What a read asks for besides the entries. */
interface ReadOptions {
  /** Relation fields to fill `related` for, comma-separated. */
  readonly expand?: string | undefined;
  readonly locale?: string | undefined;
  /** `field:slug` pairs the entries must match (where.ts); lists only. */
  readonly where?: string | undefined;
  /** A widget's own read, whose entries' widgets stay empty. */
  readonly widget?: boolean;
  /** Lists only: at most this many entries. */
  readonly limit?: number | undefined;
  /** Lists only: entries after this cursor (see listCursor below). */
  readonly cursor?: string | undefined;
}

/** What a list without `limit` returns at most, so one read stays bounded. */
const LIST_LIMIT_DEFAULT = 100;

const LIST_LIMIT_MAX = 500;

interface Language {
  readonly locale: string;
  /** The site's default, which an entry with no translation is in. */
  readonly fallback: string;
}

/** The language `?locale` asks for, if any, checked against site.ts. */
const languageOf = Effect.fnUntraced(function* (locale: string | undefined) {
  if (locale === undefined) return undefined;

  const locales: ReadonlyArray<string> = (yield* siteSettings).locales ?? [];
  const [fallback] = locales;

  if (fallback === undefined || !locales.includes(locale))
    return yield* new UnknownLocale({ locale });

  return { locale, fallback } satisfies Language;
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

/** The entries in `language`: each its published translation where it has one. */
const translated = Effect.fnUntraced(function* (
  collection: string,
  entries: ReadonlyArray<Related>,
  language: Language | undefined,
  now: string
) {
  if (language === undefined) return entries;

  const { locale, fallback } = language;
  const found =
    locale === fallback
      ? new Map<string, Related>()
      : yield* publishedBySlug(
          collection,
          entries.map(entry => translationSlug(entry.slug, locale)),
          now
        );

  return entries.map(entry => {
    const translation = found.get(translationSlug(entry.slug, locale));

    return translation
      ? { ...translation, slug: entry.slug, locale }
      : { ...entry, locale: fallback };
  });
});

/** Published entries of `collection` by slug, in `language`, with their pages. */
const placedBySlug = Effect.fnUntraced(function* (
  collection: string,
  slugs: ReadonlyArray<string>,
  language: Language | undefined,
  now: string
) {
  const found = yield* publishedBySlug(collection, slugs, now);
  const inLanguage = yield* withPaths(
    yield* translated(collection, [...found.values()], language, now),
    language?.fallback
  );

  return new Map(inLanguage.map(entry => [entry.slug, entry]));
});

/** Each expansion's entries by slug, in `language`; one query per field, not per entry. */
const relatedBySlug = (
  entries: ReadonlyArray<Related>,
  field: Expansion,
  language: Language | undefined,
  now: string
) =>
  placedBySlug(
    field.to,
    entries.flatMap(entry => slugsOf(entry.data[field.key])),
    language,
    now
  );

/** The pages of the entries menus link to, by slug. */
const pagesOf =
  (language: Language | undefined, now: string) =>
  (collection: string, slugs: ReadonlyArray<string>) =>
    Effect.map(
      placedBySlug(collection, slugs, language, now),
      found => new Map([...found].map(([slug, entry]) => [slug, entry.path]))
    );

const encodeEntry = Schema.encodeSync(PublicEntry);

// What a list read needs, named so a widget's read inside a read can be typed.
type ListServices =
  | Effect.Services<ReturnType<typeof prepared>>
  | Effect.Services<ReturnType<typeof placedBySlug>>
  | Effect.Services<ReturnType<typeof whereCondition>>
  | Effect.Services<ReturnType<typeof modelOf>>;

/** A widget's entries: the collection's latest, as JSON; none when it cannot be read. */
const widgetEntries = (
  collection: string,
  where: string | undefined,
  locale: string | undefined
): Effect.Effect<ReadonlyArray<Json>, never, ListServices> =>
  listPublished(collection, { where, locale, widget: true }).pipe(
    Effect.map(entries => entries.map(entry => encodeEntry(entry))),
    Effect.orElseSucceed(() => [])
  );

/** How blocks read sections and widgets' entries, in `language`. */
const blockReaders = (
  language: Language | undefined,
  now: string,
  widgets: boolean
) => ({
  sections: (collection: string, slugs: ReadonlyArray<string>) =>
    Effect.map(
      placedBySlug(collection, slugs, language, now),
      found => new Map([...found].map(([slug, entry]) => [slug, entry.data]))
    ),
  latest: widgets
    ? (collection: string, where: string | undefined) =>
        widgetEntries(collection, where, language?.locale)
    : undefined
});

/** The entries as the API serves them, with `related` filled for each expansion. */
const served = Effect.fnUntraced(function* (
  entries: ReadonlyArray<Related>,
  fields: ReadonlyArray<Expansion>,
  language: Language | undefined,
  now: string,
  widgets = true
) {
  const linked = yield* withMenus(entries, pagesOf(language, now));
  const placed = yield* withPaths(
    yield* withBlocks(linked, blockReaders(language, now, widgets)),
    language?.fallback
  );

  if (fields.length === 0) return placed.map(entry => new PublicEntry(entry));

  const found = yield* Effect.forEach(fields, field =>
    relatedBySlug(entries, field, language, now)
  );

  return placed.map(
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

/** What a read needs before it queries: the collection, the fields to expand, the language and the time. */
const prepared = Effect.fnUntraced(function* (
  collection: string,
  options: ReadOptions
) {
  yield* requireCollection(collection);

  return {
    fields: yield* expansions(collection, options.expand),
    language: yield* languageOf(options.locale),
    now: DateTime.formatIso(yield* DateTime.now),
    db: yield* Database
  };
});

/** How many a list returns: the ask, clamped, or the default. */
const listLimit = (limit: number | undefined) =>
  limit !== undefined && Number.isFinite(limit)
    ? Math.min(LIST_LIMIT_MAX, Math.max(1, Math.floor(limit)))
    : LIST_LIMIT_DEFAULT;

// A list cursor names its last entry: "<publishedAt>|<slug>", with an empty
// date for an undated entry. Clients build the next page's cursor from the
// last entry they received, so date then slug order needs no wrapper type.
const listCursor = (text: string | undefined) => {
  if (!text) return undefined;

  const at = text.lastIndexOf('|');
  const slug = at >= 0 ? text.slice(at + 1) : '';

  return slug ? { at: text.slice(0, at), slug } : undefined;
};

/** Entries after the cursor in newest-first order, undated ones last. */
const afterListCursor = (text: string | undefined) => {
  const cursor = listCursor(text);

  if (!cursor) return undefined;

  return cursor.at
    ? or(
        isNull(contentEntries.publishedAt),
        lt(contentEntries.publishedAt, cursor.at),
        and(
          eq(contentEntries.publishedAt, cursor.at),
          gt(contentEntries.slug, cursor.slug)
        )
      )
    : and(
        isNull(contentEntries.publishedAt),
        gt(contentEntries.slug, cursor.slug)
      );
};

/** Published entries, newest first; undated ones after, by slug. */
export const listPublished = Effect.fnUntraced(function* (
  collection: string,
  options: ReadOptions = {}
) {
  const { fields, language, now, db } = yield* prepared(collection, options);
  const newestFirst = [
    sql`${contentEntries.publishedAt} IS NULL`,
    desc(contentEntries.publishedAt),
    asc(contentEntries.slug)
  ];
  const rows = yield* db
    .select()
    .from(contentEntries)
    .where(
      and(
        published(collection, now),
        untranslated,
        yield* whereCondition(collection, options.where),
        afterListCursor(options.cursor)
      )
    )
    .orderBy(...newestFirst)
    .limit(listLimit(options.limit));
  const entries = yield* Effect.forEach(rows, relatedEntry);

  return yield* served(
    yield* translated(collection, entries, language, now),
    fields,
    language,
    now,
    options.widget !== true
  );
});

export const getPublished = Effect.fnUntraced(function* (
  collection: string,
  slug: string,
  options: ReadOptions = {}
) {
  const { fields, language, now, db } = yield* prepared(collection, options);
  const [row] = yield* db
    .select()
    .from(contentEntries)
    .where(
      and(
        published(collection, now),
        untranslated,
        eq(contentEntries.slug, slug)
      )
    );

  if (row === undefined) return yield* new EntryNotFound({ collection, slug });

  const entries = yield* translated(
    collection,
    [yield* relatedEntry(row)],
    language,
    now
  );
  const [entry] = yield* served(entries, fields, language, now);

  if (entry === undefined)
    return yield* new EntryNotFound({ collection, slug });

  return entry;
});
