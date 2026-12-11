// The rules every step must keep, read straight from the shared database
// while nothing runs.
import type { DatabaseSync } from 'node:sqlite';
import { Schema } from 'effect';
import { IndexChecks } from './index-checks';

const revisionRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      id: Schema.Number,
      path: Schema.String,
      sha: Schema.NullOr(Schema.String),
      text: Schema.NullOr(Schema.String),
      parent_sha: Schema.NullOr(Schema.String)
    })
  )
);

type Revision = ReturnType<typeof revisionRows>[number];

const fileRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      path: Schema.String,
      sha: Schema.String,
      text: Schema.String
    })
  )
);

type File = ReturnType<typeof fileRows>[number];

const pathShaRows = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ path: Schema.String, sha: Schema.String }))
);

const pathRows = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ path: Schema.String }))
);

const changeCount = (rows: ReadonlyArray<unknown>) =>
  Schema.decodeUnknownSync(
    Schema.Tuple([Schema.Struct({ changes: Schema.Number })])
  )(rows)[0].changes;

const workRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      path: Schema.String,
      status: Schema.String,
      revision: Schema.Number
    })
  )
);

/** A revision written from anything but the file's previous SHA overwrote a write. */
function lostWrites(revisions: ReadonlyArray<Revision>): Array<string> {
  const problems: Array<string> = [];
  const shas = new Map<string, string | null>();

  for (const revision of revisions) {
    const before = shas.get(revision.path) ?? null;

    if (before !== revision.parent_sha)
      problems.push(
        `${revision.path} revision ${revision.id} was written from ${revision.parent_sha ?? 'nothing'}, but the file was at ${before ?? 'nothing'}`
      );

    shas.set(revision.path, revision.sha);
  }

  return problems;
}

/** A file holds a revision: its text, or no file after a deletion. */
const holds = (file: File | undefined, revision: Revision) =>
  revision.sha === null
    ? file === undefined
    : file?.sha === revision.sha && file.text === revision.text;

/** A write the app confirmed: this file now has this SHA, from that one. */
export interface Confirmed {
  readonly path: string;
  readonly sha: string | null;
  readonly parentSha?: string | null;
  readonly by: string;
}

const records = (revision: Revision, write: Confirmed) =>
  revision.path === write.path &&
  revision.sha === write.sha &&
  (write.parentSha === undefined || revision.parent_sha === write.parentSha);

export class Checks {
  readonly #db: DatabaseSync;
  readonly #revisions = new Map<string, number>();
  readonly confirmed: Array<Confirmed> = [];
  ready = false;

  readonly index: IndexChecks;
  #changes = -1;
  #checkedConfirmed = 0;

  constructor(db: DatabaseSync) {
    this.#db = db;
    this.index = new IndexChecks(db);
  }

  #all(sql: string) {
    return this.#db.prepare(sql).all();
  }

  /** What is wrong now; empty when every rule holds. */
  run(): Array<string> {
    // Until the first instance has migrated, there is nothing to check.
    if (!this.ready) return [];

    // Every instance writes through this one connection: when nothing
    // changed since the last step, every rule still holds.
    const changes = changeCount(this.#all('SELECT total_changes() AS changes'));

    if (
      changes === this.#changes &&
      this.confirmed.length === this.#checkedConfirmed
    )
      return [];

    this.#changes = changes;
    this.#checkedConfirmed = this.confirmed.length;

    const files = new Map(
      fileRows(this.#all('SELECT path, sha, text FROM content_files')).map(
        file => [file.path, file]
      )
    );
    const revisions = revisionRows(
      this.#all(
        'SELECT id, path, sha, text, parent_sha FROM content_revisions ORDER BY id'
      )
    );

    return [
      ...this.#history(revisions, files),
      ...this.#index(files),
      ...this.index.run(files, revisions),
      ...this.#work(files),
      ...this.#confirmed(revisions)
    ];
  }

  /** Each revision was written from the one before it, and the file is the last. */
  #history(
    revisions: ReadonlyArray<Revision>,
    files: ReadonlyMap<string, File>
  ): Array<string> {
    const latest = new Map(
      revisions.map(revision => [revision.path, revision])
    );

    return [
      ...lostWrites(revisions),
      ...[...latest].flatMap(([path, revision]) =>
        holds(files.get(path), revision)
          ? []
          : [`${path} does not hold its latest revision`]
      ),
      ...[...files.keys()].flatMap(path =>
        latest.has(path) ? [] : [`${path} has no revision`]
      )
    ];
  }

  #confirmed(revisions: ReadonlyArray<Revision>): Array<string> {
    return this.confirmed
      .filter(write => !revisions.some(revision => records(revision, write)))
      .map(
        write =>
          `${write.by} was told ${write.path} is now ${write.sha ?? 'deleted'}, but no revision says so`
      );
  }

  #index(files: ReadonlyMap<string, File>): Array<string> {
    const problems: Array<string> = [];
    const entries = new Map(
      pathShaRows(this.#all('SELECT path, sha FROM content_entries')).map(
        entry => [entry.path, entry.sha]
      )
    );
    const unreadable = new Set(
      pathRows(this.#all('SELECT path FROM content_problems')).map(
        problem => problem.path
      )
    );

    for (const [path, sha] of entries)
      if (files.get(path)?.sha !== sha)
        problems.push(`the index holds ${path} at ${sha}, not its file`);

    for (const path of files.keys())
      if (/\.mdx?$/.test(path) && entries.has(path) === unreadable.has(path))
        problems.push(
          entries.has(path)
            ? `${path} is both indexed and a problem`
            : `${path} is neither indexed nor a problem`
        );

    return problems;
  }

  #work(files: ReadonlyMap<string, File>): Array<string> {
    const problems: Array<string> = [];

    for (const row of workRows(
      this.#all('SELECT path, status, revision FROM content_work')
    )) {
      const seen = this.#revisions.get(row.path) ?? 0;

      if (row.revision < seen)
        problems.push(
          `${row.path}'s revision went back from ${seen} to ${row.revision}`
        );
      if (row.status === 'trashed' && files.has(row.path))
        problems.push(`${row.path} is in Trash, but its file remains`);

      this.#revisions.set(row.path, row.revision);
    }

    return problems;
  }
}
