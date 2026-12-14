// Preview links (docs/plans/slice-5-part-2.md): anyone who can read an
// entry's copy makes a token; the site reads the copy's saved edits with it,
// without signing in, for an hour.
import type { Named } from '@gdp-ts/core';
import {
  Preview,
  PreviewNotFound,
  PublicEntry,
  type EntryRef,
  type UserId
} from '@venda/contract';
import { and, eq, gt, lte } from 'drizzle-orm';
import { DateTime, Duration, Effect } from 'effect';
import { digest, randomSecret } from '../auth/crypto';
import type { CanEditEntry } from '../auth/proofs/can-edit-entry';
import { Database } from '../database';
import { contentEntries, contentPreviews, contentWork } from './schema';
import { bodyHtml } from './html';
import { withPaths } from './paths';
import { dataFrom } from './work-read';

const LIFETIME = Duration.hours(1);

export const createPreview = <U, E>(
  _user: Named<U, UserId>,
  entry: Named<E, EntryRef>,
  _proof: CanEditEntry<U, E>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const token = yield* randomSecret;
    const now = yield* DateTime.now;
    const expiresAt = DateTime.formatIso(DateTime.addDuration(now, LIFETIME));

    yield* db
      .delete(contentPreviews)
      .where(lte(contentPreviews.expiresAt, DateTime.formatIso(now)));
    yield* db.insert(contentPreviews).values({
      tokenHash: yield* digest(token),
      collection: entry.value.collection,
      slug: entry.value.slug,
      expiresAt
    });

    return new Preview({ token, expiresAt });
  });

/** The entry a live token opens: its copy's saved edits, else its file. */
export const readPreview = (token: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const now = DateTime.formatIso(yield* DateTime.now);
    const [link] = yield* db
      .select()
      .from(contentPreviews)
      .where(
        and(
          eq(contentPreviews.tokenHash, yield* digest(token)),
          gt(contentPreviews.expiresAt, now)
        )
      );

    if (link === undefined) return yield* new PreviewNotFound();

    const where = (table: typeof contentWork | typeof contentEntries) =>
      and(eq(table.collection, link.collection), eq(table.slug, link.slug));
    const [copy] = yield* db
      .select()
      .from(contentWork)
      .where(and(where(contentWork), eq(contentWork.status, 'active')));
    const [file] = copy
      ? [copy]
      : yield* db.select().from(contentEntries).where(where(contentEntries));

    if (file === undefined) return yield* new PreviewNotFound();

    const data = dataFrom(file.dataJson);
    const [entry] = yield* withPaths(
      [{ collection: link.collection, slug: link.slug }],
      undefined
    );

    return new PublicEntry({
      collection: link.collection,
      slug: link.slug,
      path: entry?.path ?? null,
      publishedAt: file.publishedAt,
      data,
      html: bodyHtml(data)
    });
  });
