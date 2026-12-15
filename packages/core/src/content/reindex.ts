// The index rows for some changed files, read from the files as they will be
// after the write (files.ts), so a model and its entries can change in one
// batch. A config change re-reads every entry of its collection, but only
// entries whose row the new model changes are written again, so an additive
// model change on a large collection costs statements for the config, not
// for every entry. A file the index cannot read is recorded as a problem
// with the reason, never dropped.
import {
  readCollectionConfig,
  readEntry,
  readSiteConfig,
  textSha,
  type CollectionModel,
  type Entry
} from '@venda/content';
import { and, eq, inArray } from 'drizzle-orm';
import type { EffectDrizzleQueryError } from 'drizzle-orm/effect-core/errors';
import { Effect, Option, Result } from 'effect';
import { Database, type SqlWrite } from '../database';
import { fingerprintGuard, modelGuard, type Scope } from './index-version';
import { contentEntries } from './schema';
import { dropSite, saveSite, SITE_PATH } from './site';
import {
  clearProblem,
  dropCollection,
  dropEntry,
  entryValues,
  type EntryValues,
  indexedEntries,
  indexedModel,
  indexedProblems,
  recordProblem,
  saveCollection,
  saveEntry
} from './tables';

const CONFIG = /^([^/]+)\/config\.ts$/;

const ENTRY = /^[^/]+\/[^/]+\.mdx?$/;

const COLLECTION_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Read<A> = Effect.Effect<A, EffectDrizzleQueryError, Database>;

/** The files as a write will leave them. */
export interface FileView {
  /** A file's text, or undefined when it does not (or will no longer) exist. */
  readonly read: (path: string) => Read<string | undefined>;
  /** Every entry file of a collection. */
  readonly entriesOf: (collection: string) => Read<string[]>;
  /** A collection's entry files as stored now, as one fingerprint. */
  readonly fingerprintOf: (collection: string) => Read<string>;
}

/** An indexed entry row as it stands, for the rows a model change compares. */
interface Existing {
  readonly slug: string;
  readonly draft: boolean;
  readonly publishedAt: string | null;
  readonly unpublishAt: string | null;
  readonly dataJson: string;
  readonly sha: string;
  readonly sortKey: string;
}

interface OldProblem {
  readonly message: string;
  readonly line: number | null;
}

/** The index's statements, and why each unreadable file could not be read. */
interface Reindexed {
  readonly writes: SqlWrite[];
  readonly problems: Map<string, string>;
  /** Guards holding the collections this write read beyond its own files. */
  readonly guards: SqlWrite[];
  /** Those collections as read, so a refused batch can tell a move from a fault. */
  readonly scopes: Scope[];
}

interface Batch extends Reindexed {
  /** Models of the collections whose config changed in this write (null: none valid). */
  readonly models: Map<string, CollectionModel | null>;
  /** Slugs claimed in this write: `<collection>/<slug>` → path. */
  readonly slugs: Map<string, string>;
  /** Entry files this write reads again. */
  readonly entries: Set<string>;
  /** Collections whose config this write drops whole (deleted or invalid). */
  readonly dropped: Set<string>;
  /** Collections whose new model this write carries; entries compare row by row. */
  readonly whole: Set<string>;
  /** Indexed models read once per collection, with their stored JSON. */
  readonly indexed: Map<
    string,
    { readonly model: CollectionModel; readonly json: string } | null
  >;
  /** Indexed slug owners by `<collection>/<slug>`, read in chunks. */
  readonly owners: Map<string, string[]>;
  /** Entry rows standing now, by path, for collections in `whole`. */
  readonly existing: Map<string, Existing>;
  /** Problems standing now, by path, for collections in `whole`. */
  readonly oldProblems: Map<string, OldProblem>;
}

const keep = (batch: Batch, ...parts: ReadonlyArray<ReadonlyArray<SqlWrite>>) =>
  void batch.writes.push(...parts.flat());

const fail = (batch: Batch, path: string, message: string, line?: number) =>
  Effect.map(recordProblem(path, message, line), writes => {
    batch.problems.set(path, message);
    keep(batch, writes);
  });

const indexSite = Effect.fnUntraced(function* (batch: Batch, text?: string) {
  if (text === undefined)
    return keep(batch, yield* dropSite, yield* clearProblem(SITE_PATH));

  const settings = yield* Effect.result(readSiteConfig(SITE_PATH, text));

  if (Result.isFailure(settings)) {
    keep(batch, yield* dropSite);

    return yield* fail(
      batch,
      SITE_PATH,
      settings.failure.message,
      settings.failure.line
    );
  }

  keep(
    batch,
    yield* saveSite(SITE_PATH, settings.success),
    yield* clearProblem(SITE_PATH)
  );
});

const indexConfig = Effect.fnUntraced(function* (
  batch: Batch,
  path: string,
  text?: string
) {
  const collection = CONFIG.exec(path)?.[1] ?? '';

  batch.models.set(collection, null);

  if (text === undefined) {
    batch.dropped.add(collection);

    return keep(
      batch,
      yield* dropCollection(collection),
      yield* clearProblem(path)
    );
  }

  if (!COLLECTION_NAME.test(collection)) {
    batch.dropped.add(collection);
    keep(batch, yield* dropCollection(collection));

    return yield* fail(
      batch,
      path,
      'Collection folders are named in lowercase, with hyphens between words'
    );
  }

  const model = yield* Effect.result(readCollectionConfig(path, text));

  if (Result.isFailure(model)) {
    batch.dropped.add(collection);
    keep(batch, yield* dropCollection(collection));

    return yield* fail(batch, path, model.failure.message, model.failure.line);
  }

  batch.models.set(collection, model.success);
  batch.whole.add(collection);
  keep(
    batch,
    yield* saveCollection(collection, path, model.success),
    yield* clearProblem(path)
  );
});

/** The model an entry is read against: this write's, or the indexed one read once. */
const modelFor = (batch: Batch, collection: string) =>
  batch.models.has(collection)
    ? Effect.succeed(batch.models.get(collection) ?? null)
    : Effect.succeed(batch.indexed.get(collection)?.model ?? null);

/** Another file already using this slug: in this write first, then in the index. */
const slugTaken = (
  batch: Batch,
  collection: string,
  slug: string,
  path: string
) => {
  const here = batch.slugs.get(collection + '/' + slug);

  // A collection read again settles every slug in this write.
  if (here !== undefined || batch.models.has(collection)) return here;

  // A file this write reads again settles its own slug in this write.
  return batch.owners
    .get(collection + '/' + slug)
    ?.find(owner => owner !== path && !batch.entries.has(owner));
};

/** D1 binds at most 100 parameters in one statement. */
const SLUGS_PER_QUERY = 90;

/** The slug a path names, as the index stores it. */
const slugOf = (path: string) =>
  (path.split('/')[1] ?? '').replace(/\.mdx?$/, '');

/**
 * Reads, once per collection touched outside a config change, the indexed
 * model and the slug owners its entries need, in chunked queries instead
 * of one query per entry. Collected scopes guard both readings.
 */
/** The indexed owners of `collection`'s slugs, read in chunked queries. */
const readOwners = (
  batch: Batch,
  collection: string,
  slugs: ReadonlyArray<string>
) =>
  Effect.gen(function* () {
    const db = yield* Database;

    for (let at = 0; at < slugs.length; at += SLUGS_PER_QUERY) {
      const chunk = slugs.slice(at, at + SLUGS_PER_QUERY);
      const rows = yield* db
        .select({ slug: contentEntries.slug, path: contentEntries.path })
        .from(contentEntries)
        .where(
          and(
            eq(contentEntries.collection, collection),
            inArray(contentEntries.slug, chunk)
          )
        );

      for (const row of rows) {
        const key = collection + '/' + row.slug;
        const owners = batch.owners.get(key) ?? [];

        owners.push(row.path);
        batch.owners.set(key, owners);
      }
    }
  });

/** One collection's indexed model, scope and slug owners, read once. */
const readCollection = (batch: Batch, view: FileView, collection: string) =>
  Effect.gen(function* () {
    const indexed = Option.getOrNull(yield* indexedModel(collection));

    batch.indexed.set(collection, indexed);
    batch.scopes.push({
      collection,
      fingerprint: yield* view.fingerprintOf(collection),
      modelJson: indexed?.json ?? null,
      guardModel: true
    });

    const slugSet = new Set<string>();

    for (const path of batch.entries)
      if (path.split('/')[0] === collection) slugSet.add(slugOf(path));

    yield* readOwners(batch, collection, [...slugSet]);
  });

const readIndexed = (batch: Batch, view: FileView) =>
  Effect.gen(function* () {
    const collections = new Set<string>();

    for (const path of batch.entries) {
      const collection = path.split('/')[0] ?? '';

      if (!batch.models.has(collection)) collections.add(collection);
    }

    for (const collection of [...collections].sort())
      yield* readCollection(batch, view, collection);
  });

/** Whether the row an entry now makes is the row standing in the index. */
const sameRow = (
  standing: Existing | undefined,
  slug: string,
  draft: boolean,
  publishedAt: string | null,
  unpublishAt: string | null,
  dataJson: string,
  sha: string,
  sortKey: string
) =>
  standing !== undefined &&
  standing.slug === slug &&
  standing.draft === draft &&
  standing.publishedAt === publishedAt &&
  standing.unpublishAt === unpublishAt &&
  standing.dataJson === dataJson &&
  standing.sha === sha &&
  standing.sortKey === sortKey;

/**
 * Records an unreadable entry under a collection read against its new
 * model: drops a row that no longer fits, and writes the problem unless
 * the same problem already stands.
 */
const failWhole = (
  batch: Batch,
  path: string,
  message: string,
  line?: number
) =>
  Effect.gen(function* () {
    batch.problems.set(path, message);

    if (batch.existing.has(path)) keep(batch, yield* dropEntry(path));

    const old = batch.oldProblems.get(path);

    if (old?.message !== message || (old.line ?? undefined) !== line)
      keep(batch, yield* recordProblem(path, message, line));
  });

/** Clears a deleted entry as its collection's reading requires. */
const dropDeleted = (
  batch: Batch,
  path: string,
  dropped: boolean,
  whole: boolean
) =>
  Effect.gen(function* () {
    if (dropped) return undefined;

    if (whole) {
      if (batch.existing.has(path)) keep(batch, yield* dropEntry(path));
      if (batch.oldProblems.has(path)) keep(batch, yield* clearProblem(path));

      return undefined;
    }

    return keep(batch, yield* clearProblem(path));
  });

/** Stores a readable entry; a new-model collection only when its row changed. */
const saveValid = (
  batch: Batch,
  path: string,
  sha: string,
  entry: Entry,
  model: CollectionModel,
  values: EntryValues,
  dropped: boolean,
  whole: boolean
) =>
  Effect.gen(function* () {
    if (dropped) return keep(batch, yield* saveEntry(path, sha, entry, model));

    if (whole) {
      const unchanged = sameRow(
        batch.existing.get(path),
        values.slug,
        values.draft,
        values.publishedAt,
        values.unpublishAt,
        values.dataJson,
        values.sha,
        values.sortKey
      );

      if (!unchanged) keep(batch, yield* saveEntry(path, sha, entry, model));
      if (batch.oldProblems.has(path)) keep(batch, yield* clearProblem(path));

      return undefined;
    }

    return keep(
      batch,
      yield* saveEntry(path, sha, entry, model),
      yield* clearProblem(path)
    );
  });

/** Records an unreadable entry, whole-collection style or plain. */
const problem = (
  batch: Batch,
  whole: boolean,
  path: string,
  message: string,
  line?: number
) =>
  whole
    ? failWhole(batch, path, message, line)
    : fail(batch, path, message, line);

interface BadEntry {
  readonly message: string;
  readonly line: number | undefined;
}

/** An entry read against its model, its row values and its SHA, or why not. */
const checkedEntry = (model: CollectionModel, path: string, text: string) =>
  Effect.gen(function* () {
    const entry = yield* Effect.result(readEntry(model, path, text));

    if (Result.isFailure(entry))
      return Result.fail({
        message: entry.failure.message,
        line: entry.failure.line
      } satisfies BadEntry);

    const sha = yield* Effect.promise(() => textSha(text));
    const values = entryValues(sha, entry.success, model);

    return Result.isFailure(values)
      ? Result.fail({
          message: values.failure,
          line: undefined
        } satisfies BadEntry)
      : Result.succeed({ entry: entry.success, values: values.success, sha });
  });

const indexEntry = Effect.fnUntraced(function* (
  batch: Batch,
  path: string,
  text?: string
) {
  const collection = path.split('/')[0] ?? '';
  // Dropped whole: the collection rows and problems are already gone.
  const dropped = batch.dropped.has(collection);
  // Read against its new model: rows compare, problems stand or clear.
  const whole = batch.whole.has(collection);

  if (!dropped && !whole) keep(batch, yield* dropEntry(path));

  if (text === undefined)
    return yield* dropDeleted(batch, path, dropped, whole);

  const model = yield* modelFor(batch, collection);

  if (model === null)
    return yield* problem(
      batch,
      whole,
      path,
      collection +
        '/config.ts is missing or invalid, so this entry has no model'
    );

  const checked = yield* checkedEntry(model, path, text);

  if (Result.isFailure(checked))
    return yield* problem(
      batch,
      whole,
      path,
      checked.failure.message,
      checked.failure.line
    );

  const { entry, values, sha } = checked.success;
  const owner = slugTaken(batch, collection, entry.slug, path);

  if (owner !== undefined)
    return yield* problem(
      batch,
      whole,
      path,
      owner + ' already uses the slug "' + entry.slug + '"'
    );

  batch.slugs.set(collection + '/' + entry.slug, path);

  return yield* saveValid(
    batch,
    path,
    sha,
    entry,
    model,
    values,
    dropped,
    whole
  );
});

/** Rows and problems standing now, for the collections read against a new model. */
const readStanding = (batch: Batch) =>
  Effect.gen(function* () {
    for (const collection of batch.whole) {
      for (const row of yield* indexedEntries(collection))
        batch.existing.set(row.path, row);

      for (const row of yield* indexedProblems(collection))
        batch.oldProblems.set(row.path, row);
    }
  });

/** Drops rows and problems for files a new model no longer has. */
const dropVanished = (batch: Batch) =>
  Effect.gen(function* () {
    for (const collection of batch.whole) {
      for (const path of batch.existing.keys())
        if (path.split('/')[0] === collection && !batch.entries.has(path))
          keep(batch, yield* dropEntry(path));

      for (const path of batch.oldProblems.keys())
        if (path.split('/')[0] === collection && !batch.entries.has(path))
          keep(batch, yield* clearProblem(path));
    }
  });

/** Every entry of each collection whose config changed, with its scope. */
const readWhole = (batch: Batch, view: FileView) =>
  Effect.gen(function* () {
    for (const collection of batch.models.keys()) {
      for (const path of yield* view.entriesOf(collection))
        batch.entries.add(path);

      batch.scopes.push({
        collection,
        fingerprint: yield* view.fingerprintOf(collection),
        modelJson: null,
        guardModel: false
      });
    }
  });

/** The index changes for `paths`: settings first, then every entry they touch. */
export const reindex = Effect.fnUntraced(function* (
  view: FileView,
  paths: ReadonlyArray<string>
) {
  const batch: Batch = {
    writes: [],
    problems: new Map(),
    guards: [],
    scopes: [],
    models: new Map(),
    slugs: new Map(),
    entries: new Set(paths.filter(path => ENTRY.test(path))),
    dropped: new Set(),
    whole: new Set(),
    indexed: new Map(),
    owners: new Map(),
    existing: new Map(),
    oldProblems: new Map()
  };

  for (const path of [...paths].sort()) {
    if (path === SITE_PATH) yield* indexSite(batch, yield* view.read(path));
    else if (CONFIG.test(path))
      yield* indexConfig(batch, path, yield* view.read(path));
  }

  yield* readWhole(batch, view);
  yield* readStanding(batch);
  yield* readIndexed(batch, view);

  for (const path of [...batch.entries].sort())
    yield* indexEntry(batch, path, yield* view.read(path));

  yield* dropVanished(batch);

  for (const scope of batch.scopes) {
    batch.guards.push(fingerprintGuard(scope));

    if (scope.guardModel)
      batch.guards.push(modelGuard(scope.collection, scope.modelJson));
  }

  // Entry deletions first: a slug changing files (a.md out, a.mdx in, in
  // either order) must not meet the standing row on its (collection, slug)
  // key before the row it replaces is dropped.
  const drops: SqlWrite[] = [];
  const rest: SqlWrite[] = [];

  for (const write of batch.writes)
    (write.sql.includes('content_entries') &&
    write.sql.toLowerCase().includes('delete')
      ? drops
      : rest
    ).push(write);

  return {
    writes: [...drops, ...rest],
    problems: batch.problems,
    guards: batch.guards,
    scopes: batch.scopes
  } satisfies Reindexed;
});
