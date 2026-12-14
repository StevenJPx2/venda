// Emptying the trash: entries trashed before a time are gone for good, and
// their slugs free again. Their texts stay in the history. Each keeps a
// hidden record, as a discarded new draft does, so its revision never goes
// back: a stale tab's revision must not fit a new entry with the same slug. A daily task
// empties what has been in the trash for 30 days; an administrator can empty
// it now.
import { and, eq, lt, sql } from 'drizzle-orm';
import { DateTime, Duration, Effect } from 'effect';
import type { IsAdministrator } from '../auth/proofs/is-administrator';
import { Database } from '../database';
import { contentWork } from './schema';

/** How long an entry stays in the trash. */
export const TRASH_DAYS = 30;

const purgeBefore = (before: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const purged = yield* db
      .update(contentWork)
      .set({
        status: 'active',
        trashSha: null,
        trashedAt: null,
        trashedBy: null,
        baseSha: null,
        dirty: false,
        ownerId: null,
        dataJson: '{}',
        extraJson: '{}',
        publishedAt: null,
        revision: sql`${contentWork.revision} + 1`
      })
      .where(
        and(
          eq(contentWork.status, 'trashed'),
          lt(contentWork.trashedAt, before)
        )
      )
      .returning({ slug: contentWork.slug });

    return purged.length;
  });

/** Empties entries trashed before `before`, or all of them; how many went. */
export const emptyTrash = <A>(
  before: string | undefined,
  _admin: IsAdministrator<A>
) =>
  Effect.flatMap(DateTime.now, now =>
    purgeBefore(
      before ??
        DateTime.formatIso(DateTime.addDuration(now, Duration.millis(1)))
    )
  );

/** The daily task: empties entries trashed more than TRASH_DAYS ago. */
export const purgeOldTrash = Effect.flatMap(DateTime.now, now =>
  purgeBefore(
    DateTime.formatIso(
      DateTime.subtractDuration(now, Duration.days(TRASH_DAYS))
    )
  )
);
