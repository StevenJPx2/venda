// The CLI end to end against a site in memory: real command lines, the real
// contract client, and a folder on disk.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';
import { holdsAsync, matching, maybe, oneOf } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { main } from '../src/cli';
import { readFolder } from '../src/folder';
import { fakeSite } from './fake-site';

const BLOG = `export default defineCollection({ name: 'Blog', kind: 'posts', fields: {
  title: { type: 'text', required: true, max: 40 }, body: { type: 'richtext', required: true }
} });
`;

const post = (title: string) => `---\ntitle: ${title}\n---\n\nHi.\n`;

let site: ReturnType<typeof fakeSite>;
let home: string;
let dir: string;

// Effect's fetch client keeps the `fetch` it first sees, so the stub is one
// function for the whole file that sends each request to this test's site.
beforeAll(() => {
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    site.fetch(input, init)
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(async () => {
  site = fakeSite('secret');
  home = await mkdtemp(join(tmpdir(), 'venda-cli-'));
  dir = join(home, 'content');
  await site.put('blog/config.ts', BLOG);
  await site.put('blog/hello.md', post('Hello'));
});

afterEach(() => rm(home, { recursive: true, force: true }));

/** `venda <argv> --json`: its exit code and what it printed, as JSON. */
const venda = async (...argv: string[]) => {
  let printed = '';
  const code = await main(
    [...argv, '--json'],
    {
      VENDA_URL: 'https://site.test/',
      VENDA_TOKEN: 'secret',
      XDG_CONFIG_HOME: join(home, 'config')
    },
    {
      out: text => {
        printed += text;
      },
      err: text => {
        printed += text;
      }
    }
  );

  return { code, answer: decodeJson(printed) };
};

const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

/** The stable tag a failed command reports. */
const failed = async (...argv: string[]) => {
  const { code, answer } = await venda(...argv);

  expect(code).toBe(1);

  return Schema.decodeUnknownSync(
    Schema.Struct({ error: Schema.String, message: Schema.NonEmptyString })
  )(answer).error;
};

const local = (path: string) => readFile(join(dir, path), 'utf8');

describe('pull and push', () => {
  it('pulls the files, pushes what changed, and keeps track of the SHAs', async () => {
    expect((await venda('pull', dir)).answer).toEqual({
      fetched: ['blog/config.ts', 'blog/hello.md'],
      removed: [],
      conflicts: []
    });
    expect(await local('blog/hello.md')).toBe(
      site.files.get('blog/hello.md')?.text
    );

    await writeFile(join(dir, 'blog/hello.md'), post('Hello again'));
    await writeFile(join(dir, 'blog/new.md'), post('New'));
    expect((await venda('status', dir)).answer).toEqual({
      pending: [
        { path: 'blog/hello.md', kind: 'changed' },
        { path: 'blog/new.md', kind: 'new' }
      ]
    });

    const pushed = await venda('push', dir, '-m', 'Two posts');

    expect(pushed.code).toBe(0);
    expect(site.files.get('blog/hello.md')?.text).toBe(post('Hello again'));
    expect(site.files.get('blog/new.md')?.text).toBe(post('New'));
    expect(site.versions.at(-1)?.message).toBe('Two posts');
    expect((await venda('push', dir)).answer).toEqual({ written: [] });
  });

  it('refuses a push from a stale SHA, then settles it by pull, merge and resolve', async () => {
    await venda('pull', dir);
    await writeFile(join(dir, 'blog/hello.md'), post('Mine'));
    await site.put('blog/hello.md', post('Theirs'));

    expect(await failed('push', dir)).toBe('Conflict');
    expect(site.files.get('blog/hello.md')?.text).toBe(post('Theirs'));
    expect((await venda('pull', dir)).answer).toMatchObject({
      conflicts: ['blog/hello.md']
    });
    expect(await local('blog/hello.md')).toBe(post('Mine'));

    expect((await venda('resolve', 'blog/hello.md', dir)).code).toBe(0);
    expect((await venda('push', dir)).code).toBe(0);
    expect(site.files.get('blog/hello.md')?.text).toBe(post('Mine'));
  });

  it('removes files deleted on the site, and deletes files removed here', async () => {
    await venda('pull', dir);
    await site.put('blog/hello.md', null);
    expect((await venda('pull', dir)).answer).toMatchObject({
      removed: ['blog/hello.md']
    });
    await expect(local('blog/hello.md')).rejects.toThrow();

    await rm(join(dir, 'blog/config.ts'));
    expect((await venda('push', dir)).answer).toEqual({
      written: [{ path: 'blog/config.ts', kind: 'deleted' }]
    });
    expect(site.files.has('blog/config.ts')).toBe(false);
  });
});

// Edits a person makes in their folder: a new version of a post, a new
// post, or a deleted one.
const edits = Arbitrary.array(
  Arbitrary.all([
    oneOf(['blog/hello.md', 'blog/a.md', 'blog/b.md', 'blog/c.md']),
    maybe(matching(/^[A-Z][a-z ]{0,12}$/))
  ]),
  { maxLength: 6 }
);

const siteFiles = () =>
  new Map([...site.files].map(([path, file]) => [path, file.text]));

describe('a folder and its site', () => {
  it('push publishes the folder as it is, and a fresh pull gives it back', async () => {
    await holdsAsync(
      edits,
      async changes => {
        site = fakeSite('secret');
        await site.put('blog/config.ts', BLOG);
        await site.put('blog/hello.md', post('Hello'));
        await rm(dir, { recursive: true, force: true });
        await venda('pull', dir);

        for (const [path, title] of changes)
          if (title === undefined) await rm(join(dir, path), { force: true });
          else await writeFile(join(dir, path), post(title));

        expect((await venda('push', dir)).code).toBe(0);
        expect(siteFiles()).toEqual(await readFolder(dir));

        const fresh = join(home, 'fresh');

        await rm(fresh, { recursive: true, force: true });
        await venda('pull', fresh);
        expect(await readFolder(fresh)).toEqual(siteFiles());
      },
      { runs: 25 }
    );
  });
});

describe('history', () => {
  it('lists versions, shows one by a short SHA, and restores it', async () => {
    const first = site.files.get('blog/hello.md')?.sha ?? '';

    await site.put('blog/hello.md', post('Second'));

    expect((await venda('history', 'blog/hello.md')).answer).toMatchObject({
      revisions: expect.arrayContaining([
        expect.objectContaining({ sha: first })
      ])
    });
    expect(
      (await venda('show', 'blog/hello.md', '--at', first.slice(0, 7))).answer
    ).toMatchObject({ sha: first, text: post('Hello') });
    expect(
      (await venda('restore', 'blog/hello.md', '--to', first.slice(0, 7))).code
    ).toBe(0);
    expect(site.files.get('blog/hello.md')?.text).toBe(post('Hello'));

    const versions = site.versions.length;

    expect((await venda('restore', 'blog/hello.md', '--to', first)).code).toBe(
      0
    );
    expect(site.versions).toHaveLength(versions);
  });

  it('names a version it cannot find, and a file that is not there', async () => {
    expect(await failed('show', 'blog/hello.md', '--at', 'fffffff')).toBe(
      'UnknownVersion'
    );
    expect(await failed('show', 'blog/gone.md')).toBe('FileNotFound');
    expect((await venda('history', 'blog/gone.md')).answer).toMatchObject({
      revisions: []
    });
  });
});

describe('settings and entries', () => {
  it('shows and changes the site settings', async () => {
    expect(
      (await venda('site', 'set', 'name=Hill Notes', 'screen.settings=')).answer
    ).toMatchObject({
      name: 'Hill Notes',
      url: null,
      screens: { settings: '' }
    });
    expect((await venda('site')).answer).toMatchObject({ name: 'Hill Notes' });
    expect(await failed('site', 'set')).toBe('BadArgument');
  });

  it('applies site changes in order and refuses other keys', async () => {
    // The last change for a key wins, and a blank name removes it.
    expect(
      (await venda('site', 'set', 'name=First', 'name=Second')).answer
    ).toMatchObject({ name: 'Second' });
    expect((await venda('site', 'set', 'name=')).answer).toMatchObject({
      name: null
    });
    expect(await failed('site', 'set', 'title=X')).toBe('BadArgument');
    expect(await failed('site', 'set', 'screen.=x')).toBe('BadArgument');
  });
});

describe('creating entries', () => {
  it('creates and updates an entry against its model, refusing what does not fit', async () => {
    const body = join(home, 'body.md');

    await writeFile(body, 'Leaves **fall**.\n');

    expect(
      (
        await venda(
          'entry',
          'set',
          'blog',
          'autumn',
          '--set',
          'title=Autumn',
          '--markdown',
          `body=${body}`
        )
      ).answer
    ).toEqual({ path: 'blog/autumn.md', created: true });
    expect(site.files.get('blog/autumn.md')?.text).toContain(
      'Leaves **fall**.'
    );

    expect(
      (await venda('entry', 'set', 'blog', 'autumn', '--set', 'title=Later'))
        .answer
    ).toEqual({ path: 'blog/autumn.md', created: false });
    expect(site.files.get('blog/autumn.md')?.text).toContain('title: Later');
  });
});

describe('entry values', () => {
  it('reads entry values from --set, --set-json and --markdown', async () => {
    const body = join(home, 'body.md');

    await writeFile(body, 'Leaves **fall**.\n');
    await venda(
      'entry',
      'set',
      'blog',
      'autumn',
      '--set',
      'title=Autumn',
      '--markdown',
      `body=${body}`
    );

    // A value may hold =, JSON assignments parse, and malformed ones refuse.
    expect(
      (
        await venda(
          'entry',
          'set',
          'blog',
          'autumn',
          '--set',
          'title=First = light'
        )
      ).answer
    ).toEqual({ path: 'blog/autumn.md', created: false });
    expect(site.files.get('blog/autumn.md')?.text).toContain(
      'title: First = light'
    );
    expect(await failed('entry', 'set', 'blog', 'autumn', '--set', '=x')).toBe(
      'BadArgument'
    );
    expect(
      await failed('entry', 'set', 'blog', 'autumn', '--set-json', 'title={')
    ).toBe('BadArgument');

    const badBody = join(home, 'bad-body.md');

    await writeFile(badBody, '<Chart data={load()} />\n');
    expect(
      await failed(
        'entry',
        'set',
        'blog',
        'autumn',
        '--markdown',
        `body=${badBody}`
      )
    ).toBe('BadArgument');

    const before = site.files.get('blog/autumn.md')?.text;

    expect(
      await failed(
        'entry',
        'set',
        'blog',
        'autumn',
        '--set',
        `title=${'x'.repeat(41)}`
      )
    ).toBe('InvalidContent');
    expect(site.files.get('blog/autumn.md')?.text).toBe(before);
    expect(await failed('entry', 'set', 'notes', 'a', '--set', 'title=A')).toBe(
      'CollectionNotFound'
    );
    expect(await failed('entry', 'frob', 'blog', 'a')).toBe('BadArgument');
  });
});

describe('the command line', () => {
  it('imports and exports a folder', async () => {
    const site_ts = "export default defineSite({ name: 'X' });\n";

    await writeFile(join(home, 'site.ts'), site_ts);

    expect((await venda('import', home)).answer).toEqual({
      imported: 1,
      unchanged: 0
    });
    expect((await venda('export', dir)).answer).toEqual({ exported: 3 });
    expect(await local('site.ts')).toBe(site_ts);
    expect(await failed('import', join(home, 'nothing'))).toBe('NoContent');
  });

  it('imports more files than one request takes, keeping every file', async () => {
    const many = join(home, 'many');

    await mkdir(join(many, 'blog'), { recursive: true });

    for (let index = 0; index < 205; index++)
      await writeFile(
        join(many, 'blog', `post-${index}.md`),
        post(`Post ${index}`)
      );

    expect((await venda('import', many)).answer).toEqual({
      imported: 205,
      unchanged: 0
    });
    expect(site.files.get('blog/post-204.md')?.text).toBe(post('Post 204'));
  });

  it('writes types for a folder of collections', async () => {
    const typesDir = join(home, 'types-src');

    await mkdir(join(typesDir, 'notes'), { recursive: true });
    await mkdir(join(typesDir, 'case-studies'), { recursive: true });
    await writeFile(
      join(typesDir, 'notes', 'config.ts'),
      `export default defineCollection({ name: 'Notes', kind: 'posts', titleField: 'title', bodyField: 'body', fields: { title: { type: 'text', required: true }, mood: { type: 'select', options: ['calm', 'busy'], label: 'Mood' }, body: { type: 'richtext' } } });\n`
    );
    await writeFile(
      join(typesDir, 'case-studies', 'config.ts'),
      `export default defineCollection({ name: 'Case Studies', kind: 'posts', fields: { title: { type: 'text', required: true }, body: { type: 'richtext' } } });\n`
    );

    const out = join(home, 'venda.d.ts');

    expect((await venda('types', typesDir, '-o', out)).code).toBe(0);

    const text = await readFile(out, 'utf8');

    expect(text).toContain('export interface NotesData {');
    expect(text).toContain('  title: string;');
    expect(text).toContain('  /** Mood */\n  mood?: "calm" | "busy";');
    expect(text).toContain('  body?: RichTextDoc;');
    expect(text).toContain('  "notes": NotesData;');
    expect(text).toContain('export interface CaseStudiesData {');
  });

  it('logs in, and says what to do when it cannot', async () => {
    expect(
      (await venda('login', '--url', 'https://site.test', '--token', 'secret'))
        .code
    ).toBe(0);
    expect(
      await failed('login', '--url', 'https://site.test', '--token', 'wrong')
    ).toBe('Unauthenticated');
    expect(await failed('frob')).toBe('BadArgument');
    expect(await failed('history')).toBe('BadArgument');
  });
});
