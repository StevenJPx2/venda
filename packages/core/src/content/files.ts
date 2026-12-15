// The content files in D1, and the one way they change. A write is one
// atomic batch: guards on each file's base SHA (and any the caller adds),
// the files, a revision for each, and the index rows derived from the files
// as they will be. A guard that fails aborts the whole batch, so a write
// either lands entirely or not at all.
import {
  Conflict,
  CONTENT_PATH,
  ContentTooLarge,
  EntriesDoNotFit,
  InvalidContent,
  MAX_CONTENT_BYTES,
  ModelChangeTooLarge,
  WriteBusy,
  type UserId
} from '@venda/contract';
import { gitBlobSha } from '@venda/content';
import { inArray, like } from 'drizzle-orm';
import { DateTime, Effect, Option, Schedule, Schema } from 'effect';
import {
  AtomicWrites,
  Database,
  type AtomicWriteError,
  type SqlWrite
} from '../database';
import { followModels } from './model-follow';
import { reindex, type FileView } from './reindex';
import { contentFiles } from './schema';
import { assertActiveFiles, trashGuards, type Revival } from './files-trash';
import {
  fingerprintOf,
  IndexChanged,
  scopeMoved,
  type Scope
} from './index-version';

const encoder = new TextEncoder();

/** A file to write (`text`), or to delete (`text: null`), from `baseSha` (null: it must not exist). */
export interface FileChange {
  readonly path: string;
  readonly text: string | null;
  readonly baseSha: string | null;
}

/** Who a write is credited to, in its revisions. */
export interface Author {
  readonly id: UserId | null;
  readonly name: string;
}

/** One of the caller's own guards failed: what it guarded changed meanwhile. */
export class GuardRefused extends Schema.TaggedError<GuardRefused>()(
  'GuardRefused',
  { cause: Schema.Defect() }
) {}

interface WriteOptions {
  readonly revival?: Revival;
  readonly author: Author;
  readonly message: string;
  /** `strict` refuses a changed file the index cannot read; `keep` stores it as a problem (imports). */
  readonly mode: 'strict' | 'keep';
  /** More conditions for the batch, built with `guard`. */
  readonly guards?: ReadonlyArray<SqlWrite>;
  /** More statements for the batch, after the files and index. */
  readonly extra?: ReadonlyArray<SqlWrite>;
  /** Field renames (old key → new key) for a `config.ts` this write changes. */
  readonly renames?: Readonly<Record<string, string>>;
}

/** A batch condition: the whole batch aborts unless `condition` holds. */
export const guard = (
  condition: string,
  params: ReadonlyArray<unknown>
): SqlWrite => ({
  sql: `INSERT INTO content_guard (ok) SELECT ${condition}`,
  params
});

const clearGuards: SqlWrite = { sql: 'DELETE FROM content_guard', params: [] };

const baseGuard = (change: FileChange) =>
  guard('(SELECT sha FROM content_files WHERE path = ?) IS ?', [
    change.path,
    change.baseSha
  ]);

/** D1 binds at most 100 parameters in one statement. */
const PATHS_PER_QUERY = 90;

/** The current SHA of each of `paths` that exists. */
export const currentShas = (paths: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const shas = new Map<string, string>();

    for (let at = 0; at < paths.length; at += PATHS_PER_QUERY) {
      const rows = yield* db
        .select({ path: contentFiles.path, sha: contentFiles.sha })
        .from(contentFiles)
        .where(
          inArray(contentFiles.path, paths.slice(at, at + PATHS_PER_QUERY))
        );

      for (const row of rows) shas.set(row.path, row.sha);
    }

    return shas;
  });

/** A file's text and SHA, if it exists. */
export const fileAt = (path: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db
      .select({ text: contentFiles.text, sha: contentFiles.sha })
      .from(contentFiles)
      .where(inArray(contentFiles.path, [path]));

    return Option.fromNullishOr(row);
  });

/** The files as they will be after `changes`: changes first, then the database. */
const viewWith = (changes: ReadonlyArray<FileChange>): FileView => {
  const changed = new Map(changes.map(change => [change.path, change.text]));
  // Texts read with a collection's entries, so each is not read again.
  const read = new Map<string, string>();
  // Fingerprints taken from the same rows as the texts, per collection.
  const taken = new Map<string, string>();

  const fingerprint = (collection: string) =>
    Effect.gen(function* () {
      const cached = taken.get(collection);

      if (cached !== undefined) return cached;

      const text = yield* fingerprintOf(collection);

      taken.set(collection, text);

      return text;
    });

  return {
    read: path => {
      if (changed.has(path))
        return Effect.succeed(changed.get(path) ?? undefined);
      if (read.has(path)) return Effect.succeed(read.get(path));

      return Effect.map(fileAt(path), found =>
        Option.getOrUndefined(Option.map(found, file => file.text))
      );
    },
    fingerprintOf: fingerprint,
    entriesOf: collection =>
      Effect.gen(function* () {
        const db = yield* Database;
        const rows = yield* db
          .select({
            path: contentFiles.path,
            text: contentFiles.text,
            sha: contentFiles.sha
          })
          .from(contentFiles)
          .where(like(contentFiles.path, collection + '/%'));
        const paths = new Set(rows.map(row => row.path));

        for (const row of rows) read.set(row.path, row.text);

        taken.set(
          collection,
          rows
            .filter(row => row.path !== collection + '/config.ts')
            .sort((a, b) => (a.path < b.path ? -1 : 1))
            .map(row => row.path + ':' + row.sha)
            .join(',')
        );

        for (const [path, text] of changed)
          if (path.startsWith(collection + '/'))
            if (text === null) paths.delete(path);
            else paths.add(path);

        return [...paths].filter(path => !path.endsWith('/config.ts')).sort();
      })
  };
};

/** Checks each change before anything is written. */
const checked = (changes: ReadonlyArray<FileChange>) =>
  Effect.gen(function* () {
    const paths = new Set<string>();

    for (const change of changes) {
      if (!CONTENT_PATH.test(change.path))
        return yield* new InvalidContent({
          message: `${change.path} is not a content file: site.ts, <collection>/config.ts or <collection>/<slug>.md`
        });

      if (paths.has(change.path))
        return yield* new InvalidContent({
          message: `${change.path} is changed twice in one write`
        });

      if (
        change.text !== null &&
        encoder.encode(change.text).byteLength > MAX_CONTENT_BYTES
      )
        return yield* new ContentTooLarge();

      paths.add(change.path);
    }
  });

interface Prepared extends FileChange {
  readonly sha: string | null;
  readonly size: number;
}

const prepare = (change: FileChange) =>
  Effect.promise(async (): Promise<Prepared> => {
    if (change.text === null) return { ...change, sha: null, size: 0 };

    const bytes = encoder.encode(change.text);

    return { ...change, sha: await gitBlobSha(bytes), size: bytes.byteLength };
  });

/** The statements that store a file (or delete it) and record its revision. */
function fileStatements(
  file: Prepared,
  options: WriteOptions,
  at: string
): SqlWrite[] {
  const store: SqlWrite =
    file.text === null
      ? { sql: 'DELETE FROM content_files WHERE path = ?', params: [file.path] }
      : {
          sql: `INSERT INTO content_files (path, text, sha, size, updated_at, updated_by)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(path) DO UPDATE SET text = excluded.text, sha = excluded.sha,
              size = excluded.size, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          params: [
            file.path,
            file.text,
            file.sha,
            file.size,
            at,
            options.author.id
          ]
        };

  return [
    store,
    {
      sql: `INSERT INTO content_revisions (path, sha, text, parent_sha, message, author_id, author_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        file.path,
        file.sha,
        file.text,
        file.baseSha,
        options.message,
        options.author.id,
        options.author.name,
        at
      ]
    }
  ];
}

/** Fails with Conflict on the first file no longer at the SHA it was read at. */
const unmoved = (changes: ReadonlyArray<FileChange>) =>
  Effect.gen(function* () {
    const now = yield* currentShas(changes.map(change => change.path));
    const moved = changes.find(
      change => (now.get(change.path) ?? null) !== change.baseSha
    );

    if (moved)
      return yield* new Conflict({
        path: moved.path,
        sha: now.get(moved.path) ?? null
      });
  });

/** In strict mode, refuses a written file the index cannot read. */
const readable = (
  files: ReadonlyArray<Prepared>,
  problems: ReadonlyMap<string, string>,
  mode: WriteOptions['mode']
) => {
  const unreadable =
    mode === 'strict'
      ? files.find(file => file.text !== null && problems.has(file.path))
      : undefined;

  return unreadable
    ? Effect.fail(
        new InvalidContent({
          message: `${unreadable.path}: ${problems.get(unreadable.path) ?? ''}`
        })
      )
    : Effect.void;
};

/** Statements one batch may run: D1 allows 1,000 per request, reads included. */
const MAX_BATCH_STATEMENTS = 900;

/**
 * After a batch was refused: a file that moved is a Conflict naming that
 * file; a trashed entry answers as itself; a collection this write read
 * beyond its files moving is a fresh reading (IndexChanged, retried by
 * writeFiles); otherwise one of the caller's guards, if it had any;
 * otherwise a fresh reading too (its guard may have moved and settled
 * again before the checks above could see it).
 */
/** The fresh-reading signal, naming the config carried if there is one. */
const freshReading = (
  files: ReadonlyArray<Prepared>,
  scopes: ReadonlyArray<Scope>
) => {
  const config = files.find(file => file.path.endsWith('/config.ts'));

  return new IndexChanged({
    path: config?.path ?? scopes[0]?.collection ?? files[0]?.path ?? '',
    sha: config?.baseSha ?? null
  });
};

const refusal = (
  files: ReadonlyArray<Prepared>,
  options: WriteOptions,
  scopes: ReadonlyArray<Scope>,
  error: AtomicWriteError
) =>
  Effect.gen(function* () {
    yield* unmoved(files);
    yield* assertActiveFiles(files, options.revival);

    const moved = yield* scopeMoved(scopes);

    if (moved !== undefined)
      return yield* new IndexChanged({
        path: moved + '/config.ts',
        sha: null
      });

    if ((options.guards ?? []).length > 0)
      return yield* new GuardRefused({ cause: error });

    // No caller guard to answer for: the batch failed on a guard of this
    // write's own (a collection or working record moved, and may have
    // moved back before the checks above could see it). The files and
    // trash checks have had their say, so re-read rather than fail: a
    // fresh attempt either lands or exhausts into WriteBusy.
    return yield* freshReading(files, scopes);
  });

/** Writes `changes` atomically; resolves to each file's new SHA (null when deleted). */
const writeAttempt = Effect.fnUntraced(function* (
  changes: ReadonlyArray<FileChange>,
  options: WriteOptions
) {
  yield* checked(changes);
  yield* assertActiveFiles(changes, options.revival);

  // A file that moved is reported before anything else about the write; the
  // batch's own guards still decide, should one move after this look.
  yield* unmoved(changes);

  const files = yield* Effect.forEach(changes, prepare);
  const index = yield* reindex(
    viewWith(changes),
    changes.map(change => change.path)
  );

  yield* readable(files, index.problems, options.mode);

  const follow = yield* followModels(changes, options.renames ?? {});

  if (follow.refused.length)
    return yield* new EntriesDoNotFit({ entries: follow.refused });

  const at = DateTime.formatIso(yield* DateTime.now);
  const atomic = yield* AtomicWrites;
  const statements: SqlWrite[] = [
    ...files.map(baseGuard),
    ...trashGuards(changes, options.revival),
    ...index.guards,
    ...(options.guards ?? []),
    ...follow.guards,
    ...files.flatMap(file => fileStatements(file, options, at)),
    ...index.writes,
    ...follow.writes,
    ...(options.extra ?? []),
    clearGuards
  ];

  // Refuse before the batch runs: a config change that moves more entries
  // than one request can write is ModelChangeTooLarge (the CLI can make
  // an additive one, whose unchanged entries cost nothing); any other
  // oversized write is refused whole, asking for smaller writes.
  if (statements.length > MAX_BATCH_STATEMENTS) {
    const config = files.find(file => file.path.endsWith('/config.ts'));

    return config
      ? yield* new ModelChangeTooLarge({
          entries: index.writes.length + follow.writes.length,
          limit: MAX_BATCH_STATEMENTS
        })
      : yield* new InvalidContent({
          message:
            'This write makes about ' +
            statements.length +
            ' statements, over the ' +
            MAX_BATCH_STATEMENTS +
            ' one request can run. Split it into smaller writes.'
        });
  }

  yield* atomic
    .run(statements)
    .pipe(
      Effect.catchTag('AtomicWriteError', error =>
        refusal(files, options, index.scopes, error)
      )
    );

  return files.map(file => ({ path: file.path, sha: file.sha }));
});

/**
 * Re-reads after the collections it read moved, at most three times;
 * never retries a stale base (a moved file is a Conflict from unmoved,
 * before any retry). The scoped guards make a fresh reading cheap, and
 * content that keeps moving answers WriteBusy: nothing was written, so
 * the caller can simply try again.
 */
const RETRY = Schedule.recurs(3);

export const writeFiles = (
  changes: ReadonlyArray<FileChange>,
  options: WriteOptions
) =>
  writeAttempt(changes, options).pipe(
    Effect.retry({ while: Schema.is(IndexChanged), schedule: RETRY }),
    Effect.catchTag('IndexChanged', () => Effect.fail(new WriteBusy()))
  );

/** A write that changes no collection's model, so it moves no working records. */
export const writeModelFree = (
  changes: ReadonlyArray<FileChange>,
  options: WriteOptions
) =>
  writeFiles(changes, options).pipe(
    Effect.catchTag('EntriesDoNotFit', Effect.die),
    Effect.catchTag('ModelChangeTooLarge', Effect.die)
  );
