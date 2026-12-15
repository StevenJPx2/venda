// Search terms for the FTS5 trigram tables (the migration that creates
// them, kept current by database triggers). A search reaches the index
// through its longest run of letters or digits: every true match holds
// that run, so the index returns a superset and the caller checks the
// full term on those few rows. Under three characters a trigram index
// cannot answer, and callers keep their plain substring scan.
import { sql, type SQL } from 'drizzle-orm';
import { Effect } from 'effect';
import { Database } from './database';

/** The longest letter-or-digit run of at least three characters, if any. */
export const searchRun = (search: string): string | undefined =>
  [...search.matchAll(/[\p{L}\p{N}]+/gu)]
    .flatMap(match => (match[0].length >= 3 ? [match[0]] : []))
    .sort((a, b) => b.length - a.length)[0];

/** A trigram phrase matching the run as a substring, case-insensitively. */
const ftsPhrase = (run: string) => `"${run.replaceAll('"', '""')}"`;

/**
 * The where parts a search-index read starts from: the match on its longest
 * run, then `verify`, the caller's full-term substring check. Callers only
 * ask when the search has a run.
 */
export const ftsParts = (table: string, search: string, verify: SQL) => {
  const run = searchRun(search);
  const parts: SQL[] = run
    ? [sql`${sql.raw(table)} MATCH ${ftsPhrase(run)}`, verify]
    : [];

  return parts;
};

/** Rows one search-index join returns, in the order `orderBy` asks. */
export const searchRows = <Row>(
  columns: SQL,
  join: SQL,
  parts: ReadonlyArray<SQL>,
  orderBy: SQL,
  limit: number
) =>
  Effect.gen(function* () {
    if (parts.length === 0) return [];

    const db = yield* Database;

    return yield* db.all<Row>(
      sql`SELECT ${columns} FROM ${join} WHERE ${sql.join([...parts], sql` AND `)} ORDER BY ${orderBy} LIMIT ${limit}`
    );
  });

/** Rows in the keys' order, keys with no row left out. */
export const orderedBy = <Row>(
  rows: ReadonlyArray<Row>,
  keys: ReadonlyArray<string>,
  keyOf: (row: Row) => string
) => {
  const byKey = new Map(rows.map(row => [keyOf(row), row]));

  return keys.flatMap(key => byKey.get(key) ?? []);
};
