// The entry files a model change writes again: each that holds a changed
// field, moved to the new fields (models.ts writes them with the model).
import {
  moveData,
  readEntry,
  writeEntry,
  type CollectionModel,
  type FieldSources
} from '@venda/content';
import { and, like, ne } from 'drizzle-orm';
import { Effect, Option, Result } from 'effect';
import { Database } from '../database';
import type { FileChange } from './files';
import type { Unfit } from './model-follow';
import { contentFiles } from './schema';

export interface ModelStep {
  readonly collection: string;
  readonly old: CollectionModel;
  readonly next: CollectionModel;
  readonly sources: FieldSources;
}

export interface ModelPlan {
  readonly files: FileChange[];
  readonly refused: Unfit[];
  /** Entry files in the collection, all read again by the index. */
  readonly entries: number;
  /** The collection's entry files and their SHAs when read. */
  readonly fingerprint: string;
}

interface EntryFile {
  readonly path: string;
  readonly text: string;
  readonly sha: string;
}

/** An entry file's new text, or why it does not fit; none when the old model cannot read it. */
const rewrite = (step: ModelStep, file: EntryFile) =>
  Effect.gen(function* () {
    const read = yield* Effect.option(
      readEntry(step.old, file.path, file.text)
    );

    if (Option.isNone(read)) return undefined;

    const entry = read.value;
    const data = moveData(step.old, step.next, step.sources, entry.data);

    if (Result.isFailure(data)) return Result.fail(data.failure);

    const text =
      JSON.stringify(entry.data) === JSON.stringify(data.success)
        ? file.text
        : writeEntry(step.next, { ...entry, data: data.success });
    const next = yield* Effect.result(readEntry(step.next, file.path, text));

    return Result.isFailure(next)
      ? Result.fail(next.failure.message)
      : Result.succeed(text);
  });

/** The collection's entry files, read once. */
const entryFiles = (collection: string) =>
  Effect.flatMap(Database, db =>
    db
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
      )
      .orderBy(contentFiles.path)
  );

/** The files a model change writes again, and the entries it would leave unfit. */
export const planModelChange = (step: ModelStep) =>
  Effect.gen(function* () {
    const files = yield* entryFiles(step.collection);
    const refused: Unfit[] = [];
    const changes: FileChange[] = [];

    for (const file of files) {
      const text = yield* rewrite(step, file);

      if (text === undefined) continue;
      if (Result.isFailure(text))
        refused.push({ path: file.path, message: text.failure });
      else if (text.success !== file.text)
        changes.push({
          path: file.path,
          text: text.success,
          baseSha: file.sha
        });
    }

    return {
      files: changes,
      refused,
      entries: files.length,
      fingerprint: files.map(file => `${file.path}:${file.sha}`).join(',')
    } satisfies ModelPlan;
  });
