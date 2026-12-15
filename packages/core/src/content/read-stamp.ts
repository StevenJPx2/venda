// What every public read depends on, in two values: the latest revision (any
// file written moves it, the site's settings and models too) and the next
// moment a scheduled publish or unpublish date passes. A read kept under the
// same stamp is still right. Each value is one indexed seek (the revision
// primary key, and the published_at / unpublish_at indexes in schema.ts),
// so asking costs a few rows however large the index grows.
import { gt, max, min } from 'drizzle-orm';
import { DateTime, Effect } from 'effect';
import { Database } from '../database';
import { contentEntries, contentRevisions } from './schema';

export interface ReadStamp {
  readonly version: number;
  readonly until: string | null;
}

export const readStamp = Effect.gen(function* () {
  const db = yield* Database;
  const now = DateTime.formatIso(yield* DateTime.now);
  const [latest] = yield* db
    .select({ id: max(contentRevisions.id) })
    .from(contentRevisions);
  const [publishes] = yield* db
    .select({ at: min(contentEntries.publishedAt) })
    .from(contentEntries)
    .where(gt(contentEntries.publishedAt, now));
  const [unpublishes] = yield* db
    .select({ at: min(contentEntries.unpublishAt) })
    .from(contentEntries)
    .where(gt(contentEntries.unpublishAt, now));
  const until = [publishes?.at, unpublishes?.at]
    .filter(at => at !== null && at !== undefined)
    .sort()[0];

  return { version: latest?.id ?? 0, until: until ?? null } satisfies ReadStamp;
});
