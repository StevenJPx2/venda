// An entry's history in the editor: the versions of its file (either
// extension), and any one of them read with today's model, so the admin can
// compare its fields with the copy and restore them into it.
import {
  EntryNotFound,
  EntryRevision,
  EntryVersion,
  InvalidContent,
  type EntryRef
} from '@venda/contract';
import { readEntry, unpublishAtOf } from '@venda/content';
import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import { Effect } from 'effect';
import type { CanEditEntry } from '../auth/proofs/can-edit-entry';
import { Database } from '../database';
import { contentRevisions } from './schema';
import { modelFor } from './work-read';

/** At most this many versions in one page of an entry's history. */
const HISTORY_PAGE = 100;

const pathsOf = (ref: EntryRef) => [
  `${ref.collection}/${ref.slug}.md`,
  `${ref.collection}/${ref.slug}.mdx`
];

/** The entry file's versions, newest first, before `before` when given. */
export const entryHistory = <U, E>(
  ref: EntryRef,
  before: number | undefined,
  _proof: CanEditEntry<U, E>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* db
      .select({
        id: contentRevisions.id,
        sha: contentRevisions.sha,
        message: contentRevisions.message,
        authorName: contentRevisions.authorName,
        createdAt: contentRevisions.createdAt
      })
      .from(contentRevisions)
      .where(
        and(
          inArray(contentRevisions.path, pathsOf(ref)),
          before === undefined ? undefined : lt(contentRevisions.id, before)
        )
      )
      .orderBy(desc(contentRevisions.id))
      .limit(HISTORY_PAGE);

    return rows.map(
      ({ sha, ...row }) => new EntryRevision({ ...row, removed: sha === null })
    );
  });

/** One version of the entry, read with today's model. */
export const entryVersion = <U, E>(
  ref: EntryRef,
  id: number,
  _proof: CanEditEntry<U, E>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db
      .select()
      .from(contentRevisions)
      .where(
        and(
          eq(contentRevisions.id, id),
          inArray(contentRevisions.path, pathsOf(ref))
        )
      );

    if (row?.text === null || row?.text === undefined)
      return yield* new EntryNotFound(ref);

    const model = yield* modelFor(ref);
    const entry = yield* readEntry(model, row.path, row.text).pipe(
      Effect.mapError(
        error =>
          new InvalidContent({
            message: `This version does not fit today's model: ${error.message}`
          })
      )
    );

    return new EntryVersion({
      id: row.id,
      createdAt: row.createdAt,
      authorName: row.authorName,
      draft: entry.draft,
      publishedAt: entry.publishedAt ?? null,
      unpublishAt: unpublishAtOf(entry) ?? null,
      data: entry.data
    });
  });
