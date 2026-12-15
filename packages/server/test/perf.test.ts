// The read stamp and search indexes earn their keep: these plans seek and
// match instead of scanning, the triggers keep the search and media-usage
// tables current, and the reads cache keys, eviction and stamp reuse behave
// as read-cache.ts promises. Plans are read with EXPLAIN QUERY PLAN.
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { ReadStamp } from '@venda/core/content';
import { readCache, type ReadsMount } from '../src/read-cache';
import { migrations } from './support';

/** A database with every migration applied, as the app leaves it. */
const migratedDb = async () => {
  const db = new DatabaseSync(':memory:');

  for (const key of (await migrations.getKeys()).toSorted()) {
    const text = String(await migrations.getItem(key));

    for (const statement of text
      .split('--> statement-breakpoint')
      .map(each => each.trim())
      .filter(Boolean))
      db.exec(statement);
  }

  return db;
};

const planOf = (db: DatabaseSync, query: string, param: string) =>
  db
    .prepare(`EXPLAIN QUERY PLAN ${query}`)
    .all(param)
    .map(row => String(row['detail']))
    .join('\n');

const seedEntries = (db: DatabaseSync) => {
  const insert = db.prepare(
    'INSERT INTO content_entries' +
      '(collection, slug, path, draft, published_at, unpublish_at, data_json, sha, sort_key)' +
      ' VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  for (let at = 0; at < 30; at++)
    insert.run(
      'blog',
      `entry-${at}`,
      `blog/entry-${at}.md`,
      0,
      '2026-02-01T00:00:00.000Z',
      '2026-03-01T00:00:00.000Z',
      '{"title":"Quixotic"}',
      'sha',
      ''
    );
};

describe('query plans', () => {
  it('seeks the next scheduled moments instead of scanning entries', async () => {
    const db = await migratedDb();

    seedEntries(db);

    const publishes = planOf(
      db,
      'SELECT min(published_at) FROM content_entries WHERE published_at > ?',
      '2026-01-01T00:00:00.000Z'
    );
    const unpublishes = planOf(
      db,
      'SELECT min(unpublish_at) FROM content_entries WHERE unpublish_at > ?',
      '2026-01-01T00:00:00.000Z'
    );

    expect(publishes).toContain('INDEX content_entries_published_at');
    expect(publishes).not.toContain('SCAN content_entries');
    expect(unpublishes).toContain('INDEX content_entries_unpublish_at');
    expect(unpublishes).not.toContain('SCAN content_entries');
  });
});

describe('search index plans', () => {
  it('answers search from the FTS index and keeps usage rows current', async () => {
    const db = await migratedDb();

    seedEntries(db);
    db.prepare(
      'INSERT INTO media' +
        '(id, name, type, size, alt, caption, folder, version, uploaded_by, uploaded_at)' +
        ' VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'med1',
      'pic.png',
      'image/png',
      3,
      '',
      '',
      '',
      1,
      'owner',
      '2026-01-01T00:00:00.000Z'
    );
    db.prepare('UPDATE content_entries SET data_json = ? WHERE slug = ?').run(
      '{"cover":"/media/med1/pic.png"}',
      'entry-1'
    );

    const hits = db
      .prepare(
        'SELECT content_entries.slug AS slug FROM content_entries_search' +
          ' JOIN content_entries ON content_entries.rowid = content_entries_search.rowid' +
          ' WHERE content_entries_search MATCH ?'
      )
      .all('"quixotic"')
      .map(row => String(row['slug']));
    const plan = planOf(
      db,
      'SELECT content_entries.slug FROM content_entries_search' +
        ' JOIN content_entries ON content_entries.rowid = content_entries_search.rowid' +
        ' WHERE content_entries_search MATCH ?',
      '"quixotic"'
    );
    const usage = () =>
      db
        .prepare('SELECT source FROM media_usage WHERE media_id = ?')
        .all('med1')
        .map(row => String(row['source']));

    expect(hits).toContain('entry-0');
    expect(hits).not.toContain('entry-1');
    expect(plan).toContain('VIRTUAL TABLE INDEX');
    expect(usage()).toEqual(['entry']);

    db.prepare('UPDATE content_entries SET data_json = ? WHERE slug = ?').run(
      '{"title":"plain"}',
      'entry-1'
    );

    expect(usage()).toEqual([]);
  });
});

interface Fake {
  readonly mount: ReadsMount;
  readonly store: Map<string, string>;
  readonly cleared: () => number;
}

const fakeMount = (): Fake => {
  const store = new Map<string, string>();
  let clears = 0;
  const mount = {
    store,
    getItem: async (key: string) => store.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: async (key: string) => {
      store.delete(key);
    },
    clear: async () => {
      clears += 1;
      store.clear();
    }
  };

  return { mount, store, cleared: () => clears };
};

const fakeStamp = (initial: ReadStamp) => {
  let value = initial;
  let calls = 0;

  return {
    calls: () => calls,
    set: (next: ReadStamp) => {
      value = next;
    },
    stamp: async () => {
      calls += 1;

      return value;
    }
  };
};

const answerer = (body = '') => {
  let count = 0;

  return {
    count: () => count,
    answer: async () => {
      count += 1;

      return new Response(body || `{"count":${count}}`);
    }
  };
};

const get = (path: string) => new Request(`http://venda.test${path}`);

/** A cache with one blog answer kept and its stamp read once. */
const primedCache = async () => {
  const fake = fakeMount();
  const control = fakeStamp({ version: 1, until: null });
  const served = answerer();
  const cached = readCache(fake.mount, control.stamp, 'build-1');
  const first = await cached(
    get('/api/content/blog?expand=authors,authors&junk=one'),
    served.answer
  );

  return { fake, control, served, cached, first };
};

describe('read cache', () => {
  it('keys on known normalised parts', async () => {
    const { control, served, cached, first } = await primedCache();
    const again = await cached(
      get('/api/content/blog?expand=authors&other=two'),
      served.answer
    );

    expect(first.headers.get('x-venda-cache')).toBeNull();
    expect(again.headers.get('x-venda-cache')).toBe('hit');
    expect(await again.text()).toBe(await first.clone().text());
    expect(served.count()).toBe(1);
    expect(control.calls()).toBe(1);
  });

  it('re-reads the stamp after a write in this isolate', async () => {
    const { fake, control, served, cached } = await primedCache();

    control.set({ version: 2, until: null });
    await cached(get('/api/content/blog?expand=authors'), served.answer);
    // The memo still holds version 1 until its moments pass or a write comes.
    expect(control.calls()).toBe(1);
    await cached(
      new Request('http://venda.test/api/content/blog', { method: 'POST' }),
      served.answer
    );
    await cached(get('/api/content/blog?expand=authors'), served.answer);

    expect(control.calls()).toBe(2);
    expect(served.count()).toBe(3);
    expect(fake.cleared()).toBe(0);
  });
});

describe('read cache stamp expiry', () => {
  it('stops reusing a stamp at its next scheduled moment', async () => {
    const fake = fakeMount();
    const control = fakeStamp({
      version: 1,
      until: new Date(Date.now() + 30).toISOString()
    });
    const served = answerer();
    const cached = readCache(fake.mount, control.stamp, 'build-1');

    await cached(get('/api/site'), served.answer);
    await cached(get('/api/site'), served.answer);
    expect(control.calls()).toBe(1);

    await new Promise<void>(done => {
      setTimeout(() => done(), 40);
    });
    await cached(get('/api/site'), served.answer);

    expect(control.calls()).toBe(2);
  });
});

describe('read cache eviction', () => {
  it('evicts least recently used by bytes instead of clearing', async () => {
    const fake = fakeMount();
    const control = fakeStamp({ version: 1, until: null });
    const served = answerer('x'.repeat(200_000));
    const cached = readCache(fake.mount, control.stamp, 'build-1');

    for (let at = 0; at < 50; at++)
      await cached(get(`/api/content/blog?limit=${at}`), served.answer);

    expect(fake.store.size).toBeLessThan(50);
    expect(fake.cleared()).toBe(0);

    const last = await cached(get('/api/content/blog?limit=49'), served.answer);

    expect(last.headers.get('x-venda-cache')).toBe('hit');
  });
});

describe('read cache failures', () => {
  it('names keys by build and answers uncached when the store fails', async () => {
    const fake = fakeMount();
    const control = fakeStamp({ version: 1, until: null });
    const served = answerer();
    const cached = readCache(fake.mount, control.stamp, 'build-1');
    const other = readCache(fake.mount, control.stamp, 'build-2');

    await cached(get('/api/site'), served.answer);
    const rebuilt = await other(get('/api/site'), served.answer);

    expect(rebuilt.headers.get('x-venda-cache')).toBeNull();
    expect(served.count()).toBe(2);

    const broken: ReadsMount = {
      getItem: async () => {
        throw new Error('down');
      },
      setItem: async () => {
        throw new Error('down');
      },
      removeItem: async () => {
        throw new Error('down');
      }
    };
    const uncached = readCache(broken, control.stamp, 'build-1');
    const answered = await uncached(get('/api/site'), served.answer);

    expect(answered.status).toBe(200);
    expect(await answered.text()).toContain('count');
  });
});
