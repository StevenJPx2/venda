import {
  awkwardText,
  holds,
  matching,
  maybe,
  oneOf,
  record
} from '@venda/testing';
import { Arbitrary, Effect, Option, Result, Schema } from 'effect';
import { expect, it } from 'vitest';
import {
  checkEntryData,
  entryPath,
  markdownToDoc,
  readCollectionConfig,
  readEntry,
  writeEntry,
  type CollectionModel,
  type Entry,
  type FieldValue
} from '../src';

const model: CollectionModel = Effect.runSync(
  readCollectionConfig(
    'blog/config.ts',
    `export default defineCollection({
  name: 'Blog',
  kind: 'posts',
  fields: {
    title: { type: 'text', required: true, max: 40 },
    excerpt: { type: 'textarea' },
    tags: { type: 'tags' },
    rating: { type: 'number', min: 1, max: 5 },
    tone: { type: 'select', options: ['calm', 'loud'] },
    day: { type: 'date' },
    at: { type: 'datetime' },
    pinned: { type: 'boolean' },
    meta: { type: 'json' },
    body: { type: 'richtext', required: true }
  }
});`
  )
);

const read = (source: string, path = 'blog/hello-world.md') =>
  Effect.runSync(Effect.result(readEntry(model, path, source)));

function rejected(source: string, path?: string) {
  const result = read(source, path);

  if (Result.isSuccess(result))
    throw new Error('expected the entry to be rejected');

  return result.failure;
}

const DATETIME =
  /^20[0-9]{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|1[0-9]|2[0-8])T[01][0-9]:[0-5][0-9](?::[0-5][0-9])?(?:Z|[+-]0[0-9]:00)$/;

const json: Arbitrary.Arbitrary<Schema.Json> = Arbitrary.schema(Schema.Json);

const body = Arbitrary.map(
  matching(/^(?:[A-Za-z][a-z]{0,6}[ .,]){1,8}$/),
  text => Result.getOrThrow(markdownToDoc(text.trim()))
);

const fields = Arbitrary.all({
  title: matching(/^[^\s].{0,39}$/u),
  excerpt: maybe(awkwardText(30)),
  tags: maybe(Arbitrary.array(awkwardText(8), { maxLength: 4 })),
  rating: maybe(
    Arbitrary.schema(
      Schema.Number.check(Schema.isBetween({ minimum: 1, maximum: 5 }))
    )
  ),
  tone: maybe(oneOf(['calm', 'loud'])),
  day: maybe(
    matching(/^20[0-9]{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|1[0-9]|2[0-8])$/)
  ),
  at: maybe(matching(DATETIME)),
  pinned: maybe(Arbitrary.schema(Schema.Boolean)),
  meta: maybe(json),
  body
});

const entry: Arbitrary.Arbitrary<Entry> = Arbitrary.map(
  Arbitrary.all({
    fields,
    draft: Arbitrary.schema(Schema.Boolean),
    publishedAt: maybe(matching(DATETIME)),
    extra: record(matching(/^x[a-z]{0,5}$/), json, 3)
  }),
  ({ fields: values, draft, publishedAt, extra }) => ({
    collection: 'blog',
    slug: 'hello-world',
    draft,
    publishedAt,
    data: Object.fromEntries(
      Object.entries(values).filter(
        (pair): pair is [string, FieldValue] =>
          pair[1] !== undefined && pair[1] !== '' && pair[1] !== null
      )
    ),
    extra
  })
);

it('writes an entry that reads back as the same entry', () => {
  holds(entry, each => {
    expect(Result.getOrThrow(read(writeEntry(model, each)))).toEqual(each);
  });
});

it('writes one form: writing what it reads gives the same file', () => {
  holds(entry, each => {
    const written = writeEntry(model, each);

    expect(writeEntry(model, Result.getOrThrow(read(written)))).toBe(written);
  });
});

/** The file line `key:` is written on. */
const lineOf = (file: string, key: string) =>
  file.split('\n').findIndex(line => line.startsWith(`${key}:`)) + 1;

// A value each field cannot hold.
const WRONG = new Map<string, Schema.Json>(
  Object.entries({
    title: 'x'.repeat(41),
    excerpt: 3,
    tags: 'one, two',
    rating: 9,
    tone: 'shouty',
    day: '5 October',
    at: 'yesterday',
    pinned: 'yes',
    publishedAt: 'tomorrow',
    draft: 'maybe'
  })
);

it('rejects a value its field cannot hold, at that line', () => {
  holds(Arbitrary.all([entry, oneOf([...WRONG.keys()])]), ([each, key]) => {
    const file = writeEntry(model, {
      ...each,
      extra: { ...each.extra, [key]: WRONG.get(key) ?? null }
    });
    const error = rejected(file);

    expect(error.line).toBe(lineOf(file, key));
    expect(error.message).not.toBe('');
  });
});

it('lets only drafts leave required fields empty', () => {
  holds(Arbitrary.all([entry, oneOf(['title', 'body'])]), ([each, key]) => {
    const data = Object.fromEntries(
      Object.entries(each.data).filter(([name]) => name !== key)
    );
    const result = read(writeEntry(model, { ...each, data }));

    expect(Result.isSuccess(result)).toBe(each.draft);
  });
});

it('reads a block tag that is code as a problem at its line', () => {
  holds(
    Arbitrary.all([
      entry,
      Arbitrary.schema(
        Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 4 }))
      )
    ]),
    ([each, blank]) => {
      const head = writeEntry(model, {
        ...each,
        data: { ...each.data, body: { type: 'doc', content: [] } }
      });
      const file = `${head}\n${'Text\n\n'.repeat(blank)}<Chart data={load()} />\n`;

      expect(rejected(file).line).toBe(file.split('\n').length - 1);
    }
  );
});

it('reads broken frontmatter as a problem', () => {
  holds(
    matching(/^(?:[a-z]+: \[[a-z]*|: x|- a\nb: c|[a-z]+:\n  - a\n b)$/),
    yaml => {
      expect(rejected(`---\n${yaml}\n---\n`).message).not.toBe('');
    }
  );
});

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

it('names entries after their file: <collection>/<slug>.md or .mdx', () => {
  holds(
    Arbitrary.all([
      matching(/^[a-z0-9 _A-Z-]{1,10}$/),
      matching(/^[a-z0-9 _A-Z-]{1,10}$/),
      oneOf(['md', 'mdx', 'ts', 'markdown'])
    ]),
    ([collection, slug, extension]) => {
      const path = `${collection}/${slug}.${extension}`;
      const named =
        NAME.test(collection) &&
        NAME.test(slug) &&
        (extension === 'md' || extension === 'mdx');

      expect(Option.getOrUndefined(entryPath(path))).toEqual(
        named ? { collection, slug } : undefined
      );

      if (!named)
        expect(rejected('---\ndraft: true\n---\n', path).line).toBeUndefined();
    }
  );
});

it('writes each key on one line, lists of words included, and leaves empty values out', () => {
  holds(entry, each => {
    const flat = {
      ...each,
      data: { ...each.data, excerpt: '', meta: null, tags: ['a', 'b c'] },
      extra: {}
    };
    const file = writeEntry(model, flat);
    const [head = ''] = file.split('\n\n');
    const keys = head.split('\n').filter(line => /^[a-zA-Z]+:/.test(line));

    expect(keys.map(line => line.split(':')[0])).not.toContain('excerpt');
    expect(keys.map(line => line.split(':')[0])).not.toContain('meta');
    expect(head.split('\n').length).toBe(keys.length + 2);
  });
});

const jsonOf = Schema.decodeUnknownSync(
  Schema.Record(Schema.String, Schema.Json)
);

/** What an editor sends: each field's value, the body as its document. */
const saved = (each: Entry) => jsonOf(each.data);

it('takes the data of any entry that fits the model, as the editor saves it', () => {
  holds(entry, each => {
    expect(
      Result.isSuccess(
        checkEntryData(model, saved(each), each.publishedAt ?? null)
      )
    ).toBe(true);
  });
});

it('refuses a value its field cannot hold, an unknown key, and a bad date', () => {
  holds(
    Arbitrary.all([entry, oneOf([...WRONG.keys(), 'body', 'unknown'])]),
    ([each, key]) => {
      const data = saved(each);
      const result =
        key === 'publishedAt'
          ? checkEntryData(model, data, 'tomorrow')
          : checkEntryData(
              model,
              {
                ...data,
                [key]: key === 'body' ? 'Not a document' : (WRONG.get(key) ?? 1)
              },
              null
            );

      expect(Result.isFailure(result)).toBe(true);
    }
  );
});

it('takes null for any field: a cleared value', () => {
  holds(
    Arbitrary.all([entry, oneOf(Object.keys(model.fields))]),
    ([each, key]) => {
      expect(
        Result.isSuccess(
          checkEntryData(model, { ...saved(each), [key]: null }, null)
        )
      ).toBe(true);
    }
  );
});

it('refuses dates that do not exist, in publishedAt, unpublishAt and datetime fields', () => {
  const impossible = [
    '2027-13-01T09:00:00Z',
    '2027-01-01T25:00:00Z',
    '2027-01-01T09:00:00+99:00',
    '2027-02-30T09:00:00Z',
    '2027-02-29T09:00:00Z'
  ];

  for (const when of impossible) {
    expect(
      Result.isFailure(
        read('---\ntitle: Hi\npublishedAt: "' + when + '"\n---\n\nBody.\n')
      )
    ).toBe(true);
    expect(
      Result.isFailure(
        read('---\ntitle: Hi\nunpublishAt: "' + when + '"\n---\n\nBody.\n')
      )
    ).toBe(true);
    expect(Result.isFailure(checkEntryData(model, {}, when))).toBe(true);
  }

  expect(
    Result.isSuccess(
      read(
        '---\ntitle: Hi\npublishedAt: "2028-02-29T09:00:00Z"\n---\n\nBody.\n'
      )
    )
  ).toBe(true);
});
