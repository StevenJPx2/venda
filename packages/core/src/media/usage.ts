// Where a file is used: entries whose Markdown file or saved edits hold its
// address. No table keeps this; image fields and rich text both store the
// address, and its `/media/<id>/` part is unique to the file.
import type { Named } from '@gdp-ts/core';
import type { UserId } from '@venda/contract';
import { and, asc, or, sql } from 'drizzle-orm';
import { DateTime, Effect } from 'effect';
import type { CanBrowseContent } from '../auth/proofs/can-browse-content';
import { indexedEntry, visibleEntries } from '../content/admin';
import { contentEntries, contentFiles, contentWork } from '../content/schema';
import { Database } from '../database';
import { requireListed } from './media';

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
    const address = `/media/${id}/`;
    const inFile = sql`EXISTS (SELECT 1 FROM ${contentFiles} WHERE ${contentFiles.path} = ${contentEntries.path} AND instr(${contentFiles.text}, ${address}) > 0)`;
    const inEdits = sql`EXISTS (SELECT 1 FROM ${contentWork} WHERE ${contentWork.collection} = ${contentEntries.collection} AND ${contentWork.slug} = ${contentEntries.slug} AND (instr(${contentWork.dataJson}, ${address}) > 0 OR instr(${contentWork.extraJson}, ${address}) > 0))`;
    const rows = yield* db
      .select()
      .from(contentEntries)
      .where(and(visibleEntries(user, access, now), or(inFile, inEdits)))
      .orderBy(asc(contentEntries.collection), asc(contentEntries.slug))
      .limit(USAGE_LIMIT);

    return rows.map(row => indexedEntry(row, now, false));
  });
