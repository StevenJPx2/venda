// The index against a fresh reading of the files, saved copies against the
// files they started from, and what readers were served against what was
// ever published.
import type { DatabaseSync } from 'node:sqlite';
import { unpublishAtOf, type Entry, type FieldValue } from '@venda/content';
import { Option, Schema } from 'effect';
import { canonical, Expected, utc, type Model } from './expected';

interface File {
  readonly path: string;
  readonly sha: string;
  readonly text: string;
}

interface Revision {
  readonly path: string;
  readonly sha: string | null;
  readonly text: string | null;
}

const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

const entryRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      path: Schema.String,
      sha: Schema.String,
      draft: Schema.Number,
      published_at: Schema.NullOr(Schema.String),
      unpublish_at: Schema.NullOr(Schema.String),
      data_json: Schema.String
    })
  )
);

type EntryRow = ReturnType<typeof entryRows>[number];

const collectionRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({ slug: Schema.String, model_json: Schema.String })
  )
);

const cleanRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      path: Schema.String,
      collection: Schema.String,
      base_sha: Schema.String,
      data_json: Schema.String
    })
  )
);

const savedRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      path: Schema.String,
      collection: Schema.String,
      data_json: Schema.String
    })
  )
);

const dataOf = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
);

const versionRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      id: Schema.Number,
      sha: Schema.NullOr(Schema.String),
      text: Schema.NullOr(Schema.String)
    })
  )
);

const markRows = Schema.decodeUnknownSync(
  Schema.Tuple([Schema.Struct({ id: Schema.Number })])
);

const problemRows = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ path: Schema.String }))
);

const CONFIG = /^([a-z0-9-]+)\/config\.ts$/;
const ENTRY = /^([a-z0-9-]+)\/[a-z0-9-]+\.mdx?$/;

/** An entry file is indexed as it reads, or listed as a problem when it does not fit. */
function indexedAsRead(
  file: File,
  entry: Entry | null,
  row: EntryRow | undefined,
  unreadable: ReadonlySet<string>
): boolean {
  if (entry === null) return row === undefined && unreadable.has(file.path);

  return (
    row !== undefined &&
    !unreadable.has(file.path) &&
    row.sha === file.sha &&
    row.draft === Number(entry.draft) &&
    row.published_at === utc(entry.publishedAt) &&
    row.unpublish_at === utc(unpublishAtOf(entry)) &&
    canonical(decodeJson(row.data_json)) === canonical(entry.data)
  );
}

// Fields a public read fills in: menu hrefs, sections in place, widgets' items.
const FILLED = new Set(['nav', 'content']);

const asRecord = Schema.decodeUnknownOption(
  Schema.Record(Schema.String, Schema.Json)
);

const stored = (data: Schema.Json | Readonly<Record<string, FieldValue>>) =>
  Option.match(asRecord(data), {
    onNone: () => data,
    onSome: record =>
      Object.fromEntries(
        Object.entries(record).filter(([key]) => !FILLED.has(key))
      )
  });

export class IndexChecks {
  readonly #db: DatabaseSync;
  readonly #expected = new Expected();

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  #all(sql: string) {
    return this.#db.prepare(sql).all();
  }

  /** Each collection's model, read from its `config.ts` as it is now. */
  #models(files: ReadonlyMap<string, File>): Map<string, Model> {
    const models = new Map<string, Model>();

    for (const file of files.values()) {
      const collection = CONFIG.exec(file.path)?.[1];
      const model =
        collection === undefined
          ? null
          : this.#expected.model(file.path, file.sha, file.text);

      if (collection !== undefined && model !== null)
        models.set(collection, { sha: file.sha, model });
    }

    return models;
  }

  run(
    files: ReadonlyMap<string, File>,
    revisions: ReadonlyArray<Revision>
  ): Array<string> {
    const models = this.#models(files);

    return [
      ...this.#collections(models),
      ...this.#entries(files, models),
      ...this.#clean(models, revisions),
      ...this.#saved(models)
    ];
  }

  #collections(models: ReadonlyMap<string, Model>): Array<string> {
    const rows = new Map(
      collectionRows(
        this.#all('SELECT slug, model_json FROM content_collections')
      ).map(row => [row.slug, row.model_json])
    );
    const problems = [...rows.keys()].flatMap(slug =>
      models.has(slug)
        ? []
        : [`the index holds a model for ${slug} without a valid config.ts`]
    );

    for (const [slug, { model }] of models)
      if (
        canonical(decodeJson(rows.get(slug) ?? 'null')) !==
        canonical(decodeJson(JSON.stringify(model)))
      )
        problems.push(
          `the index does not hold ${slug}'s model as its config.ts declares it`
        );

    return problems;
  }

  #entries(
    files: ReadonlyMap<string, File>,
    models: ReadonlyMap<string, Model>
  ): Array<string> {
    const rows = new Map(
      entryRows(
        this.#all(
          'SELECT path, sha, draft, published_at, unpublish_at, data_json FROM content_entries'
        )
      ).map(row => [row.path, row])
    );
    const unreadable = new Set(
      problemRows(this.#all('SELECT path FROM content_problems')).map(
        row => row.path
      )
    );
    const problems = [...rows.keys()].flatMap(path =>
      files.has(path) ? [] : [`the index holds ${path}, which has no file`]
    );

    for (const file of files.values()) {
      const model = models.get(ENTRY.exec(file.path)?.[1] ?? '');
      const entry =
        model === undefined
          ? null
          : this.#expected.entry(model, file.path, file.sha, file.text);

      if (
        ENTRY.test(file.path) &&
        !indexedAsRead(file, entry, rows.get(file.path), unreadable)
      )
        problems.push(
          `the index does not hold ${file.path} as a fresh reading of it would`
        );
    }

    return problems;
  }

  /** A copy marked clean holds the fields of the file it started from. */
  #clean(
    models: ReadonlyMap<string, Model>,
    revisions: ReadonlyArray<Revision>
  ): Array<string> {
    const texts = new Map(
      revisions.map(revision => [
        `${revision.path}@${revision.sha}`,
        revision.text
      ])
    );
    const problems: Array<string> = [];

    for (const row of cleanRows(
      this.#all(
        "SELECT path, collection, base_sha, data_json FROM content_work WHERE status = 'active' AND dirty = 0 AND base_sha IS NOT NULL"
      )
    )) {
      const text = texts.get(`${row.path}@${row.base_sha}`);
      const model = models.get(row.collection);

      if (text === undefined || text === null) {
        problems.push(
          `${row.path}'s copy starts from ${row.base_sha}, which was never written`
        );
        continue;
      }

      const entry =
        model === undefined
          ? null
          : this.#expected.entry(model, row.path, row.base_sha, text);

      if (
        entry !== null &&
        canonical(entry.data) !== canonical(decodeJson(row.data_json))
      )
        problems.push(
          `${row.path}'s copy is marked clean, but its fields differ from its file`
        );
    }

    return problems;
  }

  /** Saved edits use only their model's fields: a model change moves them along. */
  #saved(models: ReadonlyMap<string, Model>): Array<string> {
    return savedRows(
      this.#all(
        "SELECT path, collection, data_json FROM content_work WHERE status = 'active' AND dirty = 1"
      )
    ).flatMap(row => {
      const fields = models.get(row.collection)?.model.fields ?? {};
      const old = Object.keys(dataOf(row.data_json)).find(
        key => !Object.hasOwn(fields, key)
      );

      return old === undefined
        ? []
        : [
            `${row.path}'s saved edits still use "${old}", which its model does not have`
          ];
    });
  }

  /**
   * Whether an entry's version, as the history serves it, is revision `id`
   * of its file read with a model the collection had between the marks.
   */
  version(
    entry: { readonly collection: string; readonly slug: string },
    id: number,
    data: Schema.Json,
    from: number,
    to: number
  ): boolean {
    const [row] = versionRows(
      this.#db
        .prepare(
          'SELECT id, sha, text FROM content_revisions WHERE id = ? AND path IN (?, ?)'
        )
        .all(
          id,
          `${entry.collection}/${entry.slug}.md`,
          `${entry.collection}/${entry.slug}.mdx`
        )
    );

    if (!row?.sha || row.text === null) return false;

    const { sha, text } = row;

    return this.#modelsBetween(`${entry.collection}/config.ts`, from, to).some(
      model => {
        const read = this.#expected.entry(
          model,
          `${entry.collection}/${entry.slug}.md`,
          sha,
          text
        );

        return (
          read !== null &&
          canonical(stored(read.data)) === canonical(stored(data))
        );
      }
    );
  }

  /** The latest revision's id: reads between two marks saw the files as they were then. */
  mark(): number {
    return markRows(
      this.#all('SELECT COALESCE(MAX(id), 0) AS id FROM content_revisions')
    )[0].id;
  }

  /**
   * Whether this entry was published with these fields at some moment
   * between the marks `from` and `to`: in the version current at `from`,
   * or in one written after it, up to `to`.
   */
  /**
   * Whether the entry was published so between the marks. Menus and blocks
   * are left out: a read fills them in (scenario.ts checks them on their own).
   */
  published(
    entry: {
      readonly collection: string;
      readonly slug: string;
      readonly data: Schema.Json;
    },
    from: number,
    to: number,
    at: number
  ): boolean {
    const path = `${entry.collection}/${entry.slug}.md`;
    const models = this.#modelsBetween(
      `${entry.collection}/config.ts`,
      from,
      to
    );
    const seen = this.#versionsBetween(path, from, to);

    return seen.some(version =>
      models.some(model => {
        const read =
          version.sha === null || version.text === null
            ? null
            : this.#expected.entry(model, path, version.sha, version.text);

        return (
          read !== null &&
          !read.draft &&
          // Served at or after `at`, so its unpublish date was still ahead.
          Date.parse(unpublishAtOf(read) ?? '9999-12-31T00:00:00Z') > at &&
          canonical(stored(read.data)) === canonical(stored(entry.data))
        );
      })
    );
  }

  /** A file's versions from the one current at `from` to the last written by `to`. */
  #versionsBetween(path: string, from: number, to: number) {
    const versions = versionRows(
      this.#db
        .prepare(
          'SELECT id, sha, text FROM content_revisions WHERE path = ? AND id <= ? ORDER BY id'
        )
        .all(path, to)
    );
    const current = versions.findLastIndex(version => version.id <= from);

    return versions.slice(Math.max(current, 0));
  }

  /** Every valid model a collection had between the marks: a model change may land while a reader reads. */
  #modelsBetween(path: string, from: number, to: number): Model[] {
    return this.#versionsBetween(path, from, to).flatMap(version => {
      const model =
        version.sha === null || version.text === null
          ? null
          : this.#expected.model(path, version.sha, version.text);

      return version.sha === null || model === null
        ? []
        : [{ sha: version.sha, model }];
    });
  }
}
