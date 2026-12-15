// Where a file is used: entries (or their saved edits) holding its address.
// The media_usage table keeps it, written by database triggers in the same
// write as each entry or working copy, so asking is one indexed join.
import type { Named } from '@gdp-ts/core';
import type { UserId } from '@venda/contract';
import { and, asc, eq } from 'drizzle-orm';
import { DateTime, Effect } from 'effect';
import type { CanBrowseContent } from '../auth/proofs/can-browse-content';
import { indexedEntry, visibleEntries } from '../content/admin';
import { contentEntries } from '../content/schema';
import { Database } from '../database';
import { requireListed } from './media';
import { mediaUsage as mediaUsageTable } from './schema';

// Enough for a details sheet; a file used more widely says so by filling it.
const USAGE_LIMIT = 100;

export const mediaUsage = <U>(
  user: Named<U, UserId>,
  id: string,
  access: CanBrowseContent<U>
) =>
  Effect.gen(function* () {
    yield* requireListed(id);

    const db = yield* Database;
    const now = DateTime.formatIso(yield* DateTime.now);
    const rows = yield* db
      .selectDistinct({ entry: contentEntries })
      .from(mediaUsageTable)
      .innerJoin(
        contentEntries,
        and(
          eq(mediaUsageTable.collection, contentEntries.collection),
          eq(mediaUsageTable.slug, contentEntries.slug)
        )
      )
      .where(
        and(eq(mediaUsageTable.mediaId, id), visibleEntries(user, access, now))
      )
      .orderBy(asc(contentEntries.collection), asc(contentEntries.slug))
      .limit(USAGE_LIMIT);

    return rows.map(row => indexedEntry(row.entry, now, false));
  });
