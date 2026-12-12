// When a write changes a collection's model, however it is written (the
// model editor, the CLI, an import), the collection's working records move
// with it in the same batch: clean copies follow their files, saved edits
// move to the new fields, and an entry in Trash must not hold a changed
// field. The batch holds only while the records are as read here.
import {
  fieldSources,
  moveData,
  readCollectionConfig,
  readEntry,
  textSha,
  type CollectionModel,
  type Entry,
  type FieldSources
} from '@venda/content';
import { Conflict } from '@venda/contract';
import { and, eq, like, ne } from 'drizzle-orm';
import { Effect, Option, Result, Schema } from 'effect';
import { Database, type SqlWrite } from '../database';
import { contentFiles, contentWork } from './schema';
import { indexedModel } from './tables';
import { textAt } from './history';

type WorkRow = typeof contentWork.$inferSelect;

const dataFrom = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
);

const CONFIG = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/config\.ts$/;

export interface Unfit {
  readonly path: string;
  readonly message: string;
}

interface Step {
  readonly old: CollectionModel;
  readonly next: CollectionModel;
  readonly sources: FieldSources;
}

/** An entry file as the new model reads it, after the write. */
interface Outcome {
  readonly oldSha: string;
  readonly sha: string;
  readonly entry: Entry;
}

/** The record's columns a model change may set. */
interface WorkState {
  readonly dataJson: string;
  readonly extraJson: string;
  readonly baseSha: string | null;
  readonly publishedAt: string | null;
}

/** A working record under the new model, or why its saved edits do not fit. */
const workState = (
  step: Step,
  row: WorkRow,
  outcome: Outcome | undefined
): Result.Result<WorkState, string> => {
  if (!row.dirty && row.status === 'active' && outcome !== undefined)
    return Result.succeed({
      dataJson: JSON.stringify(outcome.entry.data),
      extraJson: JSON.stringify(outcome.entry.extra),
      baseSha: outcome.sha,
      publishedAt: outcome.entry.publishedAt ?? null
    });

  const follows = outcome !== undefined && row.baseSha === outcome.oldSha;
  const data = moveData(
    step.old,
    step.next,
    step.sources,
    dataFrom(row.dataJson)
  );

  return Result.map(data, moved => ({
    dataJson: JSON.stringify(moved),
    extraJson: follows ? JSON.stringify(outcome.entry.extra) : row.extraJson,
    baseSha: follows ? outcome.sha : row.baseSha,
    publishedAt: row.publishedAt
  }));
};

const sameState = (row: WorkRow, state: WorkState) =>
  row.dataJson === state.dataJson &&
  row.extraJson === state.extraJson &&
  row.baseSha === state.baseSha &&
  row.publishedAt === state.publishedAt;

const updateWork = (row: WorkRow, state: WorkState): SqlWrite => ({
  sql: `UPDATE content_work SET data_json = ?, extra_json = ?, base_sha = ?, published_at = ?,
    revision = revision + 1 WHERE collection = ? AND slug = ? AND revision = ?`,
  params: [
    state.dataJson,
    state.extraJson,
    state.baseSha,
    state.publishedAt,
    row.collection,
    row.slug,
    row.revision
  ]
});

/** A trashed entry's file is kept as it was, so it must not hold a changed field. */
const trashUnfit = (step: Step, row: WorkRow) =>
  Effect.gen(function* () {
    const text =
      row.trashSha === null ? null : yield* textAt(row.path, row.trashSha);
    const read =
      text === null
        ? Option.none()
        : yield* Effect.option(readEntry(step.old, row.path, text));

    if (Option.isNone(read)) return undefined;

    const data = moveData(step.old, step.next, step.sources, read.value.data);

    return Result.isSuccess(data) &&
      JSON.stringify(read.value.data) === JSON.stringify(data.success)
      ? undefined
      : 'It is in Trash with a value this change moves; restore it first';
  });

/** The collection's entry files as the write leaves them: path → [SHA before, text after]. */
const filesAfter = (
  collection: string,
  changed: ReadonlyMap<string, string | null>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* db
      .select({
        path: contentFiles.path,
        text: contentFiles.text,
        sha: contentFiles.sha
      })
      .from(contentFiles)
      .where(
        and(
          like(contentFiles.path, `${collection}/%`),
          ne(contentFiles.path, `${collection}/config.ts`)
        )
      );

    return new Map(
      rows.map(row => [
        row.path,
        {
          oldSha: row.sha,
          text: changed.has(row.path) ? changed.get(row.path) : row.text
        }
      ])
    );
  });

const outcomeOf = (
  step: Step,
  path: string,
  file:
    | { readonly oldSha: string; readonly text: string | null | undefined }
    | undefined
) =>
  Effect.gen(function* () {
    if (file?.text === undefined || file.text === null) return undefined;

    const { text } = file;
    const entry = yield* Effect.option(readEntry(step.next, path, text));

    if (Option.isNone(entry)) return undefined;

    return {
      oldSha: file.oldSha,
      sha: yield* Effect.promise(() => textSha(text)),
      entry: entry.value
    } satisfies Outcome;
  });

/** One collection's records under its new model: the updates, a guard and what does not fit. */
const followCollection = (
  collection: string,
  step: Step,
  changed: ReadonlyMap<string, string | null>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* db
      .select()
      .from(contentWork)
      .where(eq(contentWork.collection, collection))
      .orderBy(contentWork.slug);
    const files = yield* filesAfter(collection, changed);
    const writes: SqlWrite[] = [];
    const refused: Unfit[] = [];
    let saved = 0;
    let trashed = 0;

    for (const row of rows) {
      const trash =
        row.status === 'trashed' ? yield* trashUnfit(step, row) : undefined;
      const outcome = yield* outcomeOf(step, row.path, files.get(row.path));
      const state = workState(step, row, outcome);

      if (trash !== undefined) refused.push({ path: row.path, message: trash });

      if (Result.isFailure(state))
        refused.push({
          path: row.path,
          message: `Saved changes: ${state.failure}`
        });
      else if (!sameState(row, state.success)) {
        writes.push(updateWork(row, state.success));

        if (row.status === 'trashed') trashed += 1;
        else if (row.dirty) saved += 1;
      }
    }

    const guard: SqlWrite = {
      sql: `INSERT INTO content_guard (ok) SELECT (SELECT IFNULL(group_concat(part, ','), '')
        FROM (SELECT slug || ':' || revision AS part FROM content_work WHERE collection = ? ORDER BY slug)) IS ?`,
      params: [
        collection,
        rows.map(row => `${row.slug}:${row.revision}`).join(',')
      ]
    };

    return { writes, guards: [guard], refused, saved, trashed };
  });

/** The step from a collection's indexed model to the one a new `config.ts` declares, if they differ. */
const stepOf = (
  path: string,
  collection: string,
  text: string,
  renames: Readonly<Record<string, string>>
) =>
  Effect.gen(function* () {
    const indexed = yield* indexedModel(collection);
    const next = yield* Effect.option(readCollectionConfig(path, text));

    if (Option.isNone(indexed) || Option.isNone(next)) return undefined;
    if (indexed.value.json === JSON.stringify(next.value)) return undefined;

    const sources = fieldSources(indexed.value.model, next.value, renames);

    // The renames were checked against the model the caller read; another
    // change to it landed since.
    if (Result.isFailure(sources)) {
      const db = yield* Database;
      const [file] = yield* db
        .select({ sha: contentFiles.sha })
        .from(contentFiles)
        .where(eq(contentFiles.path, path));

      return yield* new Conflict({ path, sha: file?.sha ?? null });
    }

    return {
      old: indexed.value.model,
      next: next.value,
      sources: sources.success
    };
  });

/**
 * For each `config.ts` a write changes: the working-record updates and
 * guards to add to its batch, how many saved edits and trashed entries move,
 * and the records that would not fit the new model.
 */
export const followModels = (
  changes: ReadonlyArray<{
    readonly path: string;
    readonly text: string | null;
  }>,
  renames: Readonly<Record<string, string>>
) =>
  Effect.gen(function* () {
    const changed = new Map(changes.map(change => [change.path, change.text]));
    const writes: SqlWrite[] = [];
    const guards: SqlWrite[] = [];
    const refused: Unfit[] = [];
    let saved = 0;
    let trashed = 0;

    for (const change of changes) {
      const collection = CONFIG.exec(change.path)?.[1];
      const step =
        collection === undefined || change.text === null
          ? undefined
          : yield* stepOf(change.path, collection, change.text, renames);

      if (collection === undefined || step === undefined) continue;

      const followed = yield* followCollection(collection, step, changed);

      writes.push(...followed.writes);
      guards.push(...followed.guards);
      refused.push(...followed.refused);
      saved += followed.saved;
      trashed += followed.trashed;
    }

    return { writes, guards, refused, saved, trashed };
  });
