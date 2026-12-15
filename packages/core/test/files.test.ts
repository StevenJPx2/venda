// Writing content files: every write is one batch that lands entirely or not
// at all, and the index follows the files in that same batch.
import { name } from '@gdp-ts/core';
import { MAX_FILES_PER_WRITE } from '@venda/contract';
import { asc } from 'drizzle-orm';
import { Effect, Result } from 'effect';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { canEditFiles, isAdministrator } from '../src/auth';
import {
  contentSchema,
  getPublished,
  importFiles,
  listPublished,
  listRevisions,
  pushFiles,
  revisionText,
  siteSettings,
  textSha,
  type FileChange
} from '../src/content';
import { AtomicWrites, Database } from '../src/database';
import { admin, author, BLOG, post, writeHarness } from './write-support';

let h: Awaited<ReturnType<typeof writeHarness>>;

beforeEach(async () => {
  h = await writeHarness();
});

afterEach(() => h.close());

const push = (changes: ReadonlyArray<FileChange>, as = admin) =>
  h.run(
    Effect.result(
      name(as, user =>
        Effect.flatMap(canEditFiles(user), proof =>
          pushFiles(user, 'A change', changes, proof)
        )
      )
    )
  );

const importAll = (files: ReadonlyArray<{ path: string; text: string }>) =>
  h.run(
    name(admin, user =>
      Effect.flatMap(isAdministrator(user), proof =>
        importFiles(user, files, proof)
      )
    )
  );

const sha = async (path: string) => textSha((await h.file(path)) ?? '');

const problems = () =>
  h.run(
    Effect.flatMap(Database, db =>
      db
        .select({
          path: contentSchema.contentProblems.path,
          message: contentSchema.contentProblems.message
        })
        .from(contentSchema.contentProblems)
        .orderBy(asc(contentSchema.contentProblems.path))
    )
  );

// Every published entry, page by page past the list's cap.
const titles = async () => {
  const all: unknown[] = [];
  let cursor: string | undefined;

  for (;;) {
    const page = await h.run(listPublished('blog', { limit: 500, cursor }));

    all.push(...page.map(entry => entry.data.title));

    const last = page.at(-1);

    if (page.length < 500 || last === undefined) break;

    cursor = `${last.publishedAt ?? ''}|${last.slug}`;
  }

  return all.sort();
};

describe('a write', () => {
  it('changes several files at once, each from the SHA it was read at', async () => {
    const written = await push([
      {
        path: 'blog/hello.md',
        text: post('Hello again'),
        baseSha: await sha('blog/hello.md')
      },
      { path: 'blog/third.md', text: post('Third'), baseSha: null }
    ]);

    expect(Result.isSuccess(written)).toBe(true);
    expect(await titles()).toEqual(['Hello again', 'Second', 'Third']);
    expect((await h.revisions()).map(each => each.path)).toEqual([
      'blog/hello.md',
      'blog/third.md'
    ]);
  });

  it('writes nothing when any one file moved since it was read', async () => {
    const stale = await sha('blog/second.md');

    await h.outside('blog/second.md', post('Moved'));

    const written = await push([
      { path: 'blog/third.md', text: post('Third'), baseSha: null },
      { path: 'blog/second.md', text: post('Mine'), baseSha: stale }
    ]);

    expect(Result.isFailure(written) && written.failure._tag).toBe('Conflict');
    expect(await h.file('blog/third.md')).toBeUndefined();
    expect(await titles()).toEqual(['Hello', 'Moved']);
  });

  it('refuses a file the index cannot read, and a path that is not content', async () => {
    const unreadable = await push([
      { path: 'blog/broken.md', text: '---\nexcerpt: x\n---\n', baseSha: null }
    ]);
    const elsewhere = await push([
      { path: 'README.md', text: 'Hi', baseSha: null }
    ]);

    expect(Result.isFailure(unreadable) && unreadable.failure._tag).toBe(
      'InvalidContent'
    );
    expect(Result.isFailure(elsewhere) && elsewhere.failure._tag).toBe(
      'InvalidContent'
    );
    expect(await h.file('blog/broken.md')).toBeUndefined();
  });

  it('is for administrators and editors only', async () => {
    const refused = await push(
      [{ path: 'blog/third.md', text: post('Third'), baseSha: null }],
      author
    );

    expect(Result.isFailure(refused) && refused.failure._tag).toBe('Forbidden');
  });

  it('records a deletion as a revision, and takes the entry out of the index', async () => {
    await push([
      {
        path: 'blog/second.md',
        text: null,
        baseSha: await sha('blog/second.md')
      }
    ]);

    expect(await titles()).toEqual(['Hello']);
    expect(await h.revisions()).toEqual([
      { path: 'blog/second.md', message: 'A change', author: 'admin' }
    ]);
  });
});

describe('the index follows the files', () => {
  it('reads every entry again when the model changes, in the same write', async () => {
    await push([
      {
        path: 'blog/config.ts',
        text: BLOG.replace('max: 40', 'max: 5'),
        baseSha: await sha('blog/config.ts')
      }
    ]);

    expect(await titles()).toEqual(['Hello']);
    expect((await problems()).map(problem => problem.path)).toEqual([
      'blog/second.md'
    ]);

    await push([
      {
        path: 'blog/config.ts',
        text: BLOG,
        baseSha: await sha('blog/config.ts')
      }
    ]);

    expect(await titles()).toEqual(['Hello', 'Second']);
    expect(await problems()).toEqual([]);
  });

  it('reads entries changed with their model against the new model', async () => {
    const written = await push([
      {
        path: 'blog/config.ts',
        text: BLOG.replace(
          'required: true, max: 40 }',
          "required: true, max: 40 }, mood: { type: 'text', required: true }"
        ),
        baseSha: await sha('blog/config.ts')
      },
      {
        path: 'blog/hello.md',
        text: '---\ntitle: Hello\nmood: calm\n---\n\nHi.\n',
        baseSha: await sha('blog/hello.md')
      }
    ]);

    expect(Result.isSuccess(written)).toBe(true);
    expect((await h.run(getPublished('blog', 'hello'))).data.mood).toBe('calm');
    expect((await problems()).map(problem => problem.path)).toEqual([
      'blog/second.md'
    ]);
  });
});

describe('the index after a removal or a clash', () => {
  it('leaves entries without a model as problems when their config goes', async () => {
    await push([
      {
        path: 'blog/config.ts',
        text: null,
        baseSha: await sha('blog/config.ts')
      }
    ]);

    expect((await problems()).map(problem => problem.path)).toEqual([
      'blog/hello.md',
      'blog/second.md'
    ]);
  });

  it('gives a slug to one file only', async () => {
    await importAll([{ path: 'blog/hello.mdx', text: post('Twin') }]);

    expect(await problems()).toEqual([
      { path: 'blog/hello.mdx', message: expect.stringMatching(/\S/) }
    ]);
  });

  it('takes the site settings from site.ts, and none from a broken one', async () => {
    await importAll([
      {
        path: 'site.ts',
        text: "export default defineSite({ name: 'Hill Notes' });"
      }
    ]);
    expect(await h.run(siteSettings)).toMatchObject({ name: 'Hill Notes' });

    await importAll([{ path: 'site.ts', text: 'not a config' }]);
    expect(await h.run(siteSettings)).toEqual({});
    expect((await problems()).map(problem => problem.path)).toEqual([
      'site.ts'
    ]);
  });
});

describe('history', () => {
  it('lists every version newest first, a deletion included, and keeps old texts', async () => {
    const first = await sha('blog/second.md');

    await h.outside('blog/second.md', post('Second, again'));
    await h.outside('blog/second.md', null);

    const { versions, older, text } = await h.run(
      name(admin, user =>
        Effect.gen(function* () {
          const proof = yield* canEditFiles(user);
          const all = yield* listRevisions('blog/second.md', undefined, proof);

          return {
            versions: all,
            older: yield* listRevisions('blog/second.md', all[1]?.id, proof),
            text: yield* revisionText('blog/second.md', first, proof)
          };
        })
      )
    );

    expect(versions.map(each => each.sha === null)).toEqual([
      true,
      false,
      false
    ]);
    expect(versions[2]?.sha).toBe(first);
    expect(older).toHaveLength(1);
    expect(text).toBe(post('Second'));
  });
});

describe('import', () => {
  it('takes a full batch of a maximum write at once', async () => {
    const files = Array.from({ length: MAX_FILES_PER_WRITE }, (_, index) => ({
      path: `blog/many-${index}.md`,
      text: post(`Many ${index}`)
    }));

    expect(await importAll(files)).toEqual({
      imported: MAX_FILES_PER_WRITE,
      unchanged: 0
    });
    expect(await importAll(files)).toEqual({
      imported: 0,
      unchanged: MAX_FILES_PER_WRITE
    });
    expect(await titles()).toHaveLength(MAX_FILES_PER_WRITE + 2);
  });

  it('keeps unreadable files as problems, and adds nothing when run again', async () => {
    const files = [
      { path: 'blog/broken.md', text: '---\nexcerpt: x\n---\n' },
      { path: 'blog/third.md', text: post('Third') }
    ];

    expect(await importAll(files)).toEqual({ imported: 2, unchanged: 0 });
    expect(await h.file('blog/broken.md')).toBeDefined();
    expect((await problems()).map(problem => problem.path)).toEqual([
      'blog/broken.md'
    ]);
    expect(await importAll(files)).toEqual({ imported: 0, unchanged: 2 });
    expect(await h.revisions()).toHaveLength(2);
  });
});

/** Runs `effect` counting the statements of every atomic batch it runs. */
const counted = async <A, E>(
  effect: Effect.Effect<A, E, Database | AtomicWrites>
) => {
  const sizes: number[] = [];
  const value = await h.run(
    Effect.gen(function* () {
      const atomic = yield* AtomicWrites;

      return yield* effect.pipe(
        Effect.provideService(AtomicWrites, {
          run: statements =>
            atomic.run(statements).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  sizes.push(statements.length);
                })
              )
            )
        })
      );
    })
  );

  return { value, sizes };
};

const countedPush = (changes: ReadonlyArray<FileChange>) =>
  counted(
    Effect.result(
      name(admin, user =>
        Effect.flatMap(canEditFiles(user), proof =>
          pushFiles(user, 'A change', changes, proof)
        )
      )
    )
  );

const manyFiles = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    path: 'blog/many-' + index + '.md',
    text: post('Many ' + index)
  }));

const importMany = async (count: number) => {
  const files = manyFiles(count);

  for (let at = 0; at < files.length; at += MAX_FILES_PER_WRITE)
    await importAll(files.slice(at, at + MAX_FILES_PER_WRITE));
};

describe('statement budgets', () => {
  it('runs a largest allowed batch in under 900 batch statements', async () => {
    const files = manyFiles(MAX_FILES_PER_WRITE);
    const { sizes } = await counted(
      name(admin, user =>
        Effect.flatMap(isAdministrator(user), proof =>
          importFiles(user, files, proof)
        )
      )
    );

    // The reads around the batch are chunked by collection or by 90 paths,
    // so the batch is the count that decides the D1 limit.
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.reduce((total, size) => total + size, 0)).toBeLessThan(900);
  });

  it('changes a model additively over 600 entries in a handful of statements', async () => {
    await importMany(600);

    const text = BLOG.replace(
      "body: { type: 'richtext', required: true }",
      "body: { type: 'richtext', required: true }, mood: { type: 'text' }"
    );
    const { value, sizes } = await countedPush([
      { path: 'blog/config.ts', text, baseSha: await sha('blog/config.ts') }
    ]);

    expect(Result.isSuccess(value)).toBe(true);
    expect(sizes.reduce((total, size) => total + size, 0)).toBeLessThan(100);
    expect(await titles()).toHaveLength(602);
  });

  it('refuses a model change moving 600 entries with ModelChangeTooLarge, running no batch', async () => {
    await importMany(600);

    // Every imported title is longer than the new maximum, so every entry
    // becomes a problem under the new model.
    const text = BLOG.replace('max: 40', 'max: 5');
    const { value, sizes } = await countedPush([
      { path: 'blog/config.ts', text, baseSha: await sha('blog/config.ts') }
    ]);

    expect(Result.isFailure(value) && value.failure._tag).toBe(
      'ModelChangeTooLarge'
    );
    expect(sizes).toEqual([]);
    expect(await titles()).toHaveLength(602);
  });
});

describe('impossible dates', () => {
  const future =
    '---\ntitle: Future\npublishedAt: "2027-13-01T09:00:00Z"\n---\n\nHi.\n';

  it('refuses an entry whose publishedAt is not a real date', async () => {
    const written = await push([
      { path: 'blog/future.md', text: future, baseSha: null }
    ]);

    expect(Result.isFailure(written) && written.failure._tag).toBe(
      'InvalidContent'
    );
    expect(await h.file('blog/future.md')).toBeUndefined();
  });

  it('keeps an imported impossible date as a problem, never published now', async () => {
    expect(await importAll([{ path: 'blog/future.md', text: future }])).toEqual(
      { imported: 1, unchanged: 0 }
    );
    expect((await problems()).map(problem => problem.message)).toEqual([
      expect.stringMatching(/publishedAt/)
    ]);
    expect(await titles()).not.toContain('Future');
  });
});
