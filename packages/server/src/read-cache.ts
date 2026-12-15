// Public reads, kept in the `reads` storage mount (memory in each isolate by
// default; nitro.config.ts can point it at Redis or another store). A kept
// answer is served while the read stamp it was made under still holds: no
// file written since and no scheduled date passed (core read-stamp.ts). The
// stamp is re-read at most every few seconds in this isolate, never past
// the next scheduled moment, and at once after any write this isolate
// serves. Keys name only the query parts the API reads, normalised, under
// the build version, so neither junk parameters nor an older build's
// answers can be served. Kept answers are evicted least-recently-used by
// count and by bytes; the mount is never cleared, and a store that fails
// simply answers uncached.
import type { ReadStamp } from '@venda/core/content';
import { Option, Predicate, Schema } from 'effect';

/** The parts of a Nitro storage mount the cache uses. */
export interface ReadsMount {
  getItem(key: string): Promise<string | number | boolean | object | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// Published content and the site's settings and redirects; not comments,
// which change without a file, nor previews of unpublished work.
const CACHED =
  /^\/api\/(site|redirects(\/match)?|content\/[^/]+(\/[^/]+(\/references)?)?)$/;

// Answers kept at most, by count and by total body bytes.
const KEPT = 2000;
const KEPT_BYTES = 8 * 1024 * 1024;
// How long one isolate may reuse a stamp before asking the database again.
const STAMP_TTL_MS = 2000;

// The only query parts the cached endpoints read (contract content.ts).
const KNOWN = ['cursor', 'expand', 'limit', 'locale', 'path', 'where'];

const Kept = Schema.Struct({
  version: Schema.Number,
  until: Schema.NullOr(Schema.String),
  body: Schema.String
});

const decodeKept = Schema.decodeUnknownOption(Schema.fromJsonString(Kept));

const listParts = (value: string, sort: boolean) => {
  const parts = [
    ...new Set(value.split(',').flatMap(part => part.trim() || []))
  ];

  return (sort ? parts.toSorted() : parts).join(',');
};

const normalised = (name: string, raw: string) => {
  if (name === 'expand') return listParts(raw, false);
  if (name === 'where') return listParts(raw, true);
  if (name === 'limit' && /^\d+$/.test(raw)) return String(Number(raw));

  return raw;
};

/** The known query parts of `url`, normalised; unknown parts never key. */
const queryText = (url: URL) =>
  KNOWN.flatMap(name => {
    const raw = url.searchParams.get(name)?.trim() ?? '';
    const value = raw ? normalised(name, raw) : '';

    return value ? [`${name}=${value}`] : [];
  }).join('&');

// unstorage cuts keys at ? and reads / and : as separators, hence the
// encoding; the build version leads, so a deploy orphans old answers.
const cacheKey = (build: string, url: URL) =>
  encodeURIComponent(`${build} ${url.pathname} ${queryText(url)}`);

/** The stamp, re-read at most every STAMP_TTL_MS and never past `until`. */
const stampMemo = (stamp: () => Promise<ReadStamp>) => {
  let memo: { value: ReadStamp; untilMs: number } | undefined;

  return {
    current: async () => {
      const now = Date.now();

      if (memo && now < memo.untilMs) return memo.value;

      const value = await stamp();
      const scheduled =
        value.until === null ? Infinity : Date.parse(value.until);
      const untilMs = Math.min(
        now + STAMP_TTL_MS,
        Number.isFinite(scheduled) ? scheduled : now + STAMP_TTL_MS
      );

      memo = { value, untilMs };

      return value;
    },
    forget: () => {
      memo = undefined;
    }
  };
};

/** Kept answers by key and body bytes, least-recently-used first. */
const keptStore = (mount: ReadsMount) => {
  const kept = new Map<string, number>();
  let total = 0;

  const forget = async (key: string) => {
    const bytes = kept.get(key);

    if (bytes === undefined) return;

    kept.delete(key);
    total -= bytes;
    await mount.removeItem(key).catch(() => undefined);
  };

  return {
    touch: (key: string) => {
      const bytes = kept.get(key);

      if (bytes === undefined) return;

      kept.delete(key);
      kept.set(key, bytes);
    },
    store: async (key: string, stamp: ReadStamp, body: string) => {
      const bytes = new TextEncoder().encode(body).byteLength;

      if (bytes > KEPT_BYTES) return;

      await forget(key);

      while (kept.size >= KEPT || total + bytes > KEPT_BYTES) {
        const oldest = kept.keys().next().value;

        if (oldest === undefined) break;

        await forget(oldest);
      }

      kept.set(key, bytes);
      total += bytes;
      await mount
        .setItem(key, JSON.stringify({ ...stamp, body }))
        .catch(() => undefined);
    }
  };
};

export function readCache(
  mount: ReadsMount,
  stamp: () => Promise<ReadStamp>,
  build: string
) {
  const memo = stampMemo(stamp);
  const kept = keptStore(mount);

  return async function cached(
    request: Request,
    answer: () => Promise<Response>
  ): Promise<Response> {
    const url = new URL(request.url);

    if (request.method !== 'GET' || !CACHED.test(url.pathname)) {
      memo.forget();

      return answer();
    }

    let now: ReadStamp;

    try {
      now = await memo.current();
    } catch {
      return answer();
    }

    const key = cacheKey(build, url);
    const raw = await mount.getItem(key).catch(() => null);
    // unstorage parses JSON values on read; the text is what was kept.
    const hit = Option.filter(
      decodeKept(Predicate.isString(raw) ? raw : JSON.stringify(raw)),
      each => each.version === now.version && each.until === now.until
    );

    if (Option.isSome(hit)) {
      kept.touch(key);

      return new Response(hit.value.body, {
        headers: { 'Content-Type': 'application/json', 'X-Venda-Cache': 'hit' }
      });
    }

    const response = await answer();

    if (response.status !== 200) return response;

    const body = await response
      .clone()
      .text()
      .catch(() => undefined);

    if (body !== undefined) await kept.store(key, now, body);

    return response;
  };
}
