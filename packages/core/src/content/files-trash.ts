// Ordinary writes cannot revive a trashed entry, including through the other
// Markdown extension. Only the restore operation supplies a matching revision.
import { EntryTrashed } from '@venda/contract';
import { and, eq, inArray } from 'drizzle-orm';
import { Effect } from 'effect';
import { Database, type SqlWrite } from '../database';
import type { FileChange } from './files';
import { contentWork } from './schema';

export interface Revival {
  readonly path: string;
  readonly revision: number;
}

const refAt = (path: string) => {
  const match = /^([^/]+)\/([^/]+)\.mdx?$/.exec(path);

  return match?.[1] && match[2]
    ? { collection: match[1], slug: match[2] }
    : undefined;
};

/** D1 binds at most 100 parameters in one statement; two per slug leaves room. */
const SLUGS_PER_QUERY = 40;

/**
 * Refuses the first changed entry that is in Trash, read in chunked queries
 * by collection instead of one query per file: the batch then holds
 * statements for the files, not for checking them.
 */
export const assertActiveFiles = (
  files: ReadonlyArray<FileChange>,
  revival: Revival | undefined
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const refs = files.flatMap(file => {
      const ref = refAt(file.path);

      return ref && revival?.path !== file.path ? [ref] : [];
    });
    const byCollection = new Map<string, Set<string>>();

    for (const ref of refs) {
      const slugs = byCollection.get(ref.collection) ?? new Set<string>();

      slugs.add(ref.slug);
      byCollection.set(ref.collection, slugs);
    }

    const trashed = new Set<string>();

    for (const [collection, slugs] of byCollection) {
      const list = [...slugs];

      for (let at = 0; at < list.length; at += SLUGS_PER_QUERY) {
        const rows = yield* db
          .select({ slug: contentWork.slug })
          .from(contentWork)
          .where(
            and(
              eq(contentWork.collection, collection),
              inArray(contentWork.slug, list.slice(at, at + SLUGS_PER_QUERY)),
              eq(contentWork.status, 'trashed')
            )
          );

        for (const row of rows) trashed.add(collection + '/' + row.slug);
      }
    }

    const blocked = refs.find(ref =>
      trashed.has(ref.collection + '/' + ref.slug)
    );

    if (blocked) return yield* new EntryTrashed(blocked);
  });

/** A trash decision made after the pre-check still aborts the batch. */
export function trashGuards(
  files: ReadonlyArray<FileChange>,
  revival: Revival | undefined
): SqlWrite[] {
  return files.flatMap(file => {
    const ref = refAt(file.path);

    if (!ref) return [];

    const active = `NOT EXISTS (SELECT 1 FROM content_work
      WHERE collection = ? AND slug = ? AND status = 'trashed')`;

    return [
      {
        sql: `INSERT INTO content_guard (ok) SELECT ${active}${
          revival?.path === file.path
            ? " OR EXISTS (SELECT 1 FROM content_work WHERE path = ? AND revision = ? AND status = 'trashed')"
            : ''
        }`,
        params:
          revival?.path === file.path
            ? [ref.collection, ref.slug, revival.path, revival.revision]
            : [ref.collection, ref.slug]
      }
    ];
  });
}
