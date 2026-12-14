// Public reads, kept in the `reads` storage mount (memory in each isolate by
// default; nitro.config.ts can point it at Redis or another store). A kept
// answer is served while the read stamp it was made under still holds: no
// file written since and no scheduled date passed (core read-stamp.ts).
import type { ReadStamp } from '@venda/core/content';
import { Option, Predicate, Schema } from 'effect';

/** The parts of a Nitro storage mount the cache uses. */
export interface ReadsMount {
  getItem(key: string): Promise<string | number | boolean | object | null>;
  setItem(key: string, value: string): Promise<void>;
  clear(): Promise<void>;
}

// Published content and the site's settings and redirects; not comments,
// which change without a file, nor previews of unpublished work.
const CACHED =
  /^\/api\/(site|redirects(\/match)?|content\/[^/]+(\/[^/]+(\/references)?)?)$/;

// Answers kept at most; past it the mount starts over.
const KEPT = 2000;

const Kept = Schema.Struct({
  version: Schema.Number,
  until: Schema.NullOr(Schema.String),
  body: Schema.String
});

const decodeKept = Schema.decodeUnknownOption(Schema.fromJsonString(Kept));

export function readCache(mount: ReadsMount, stamp: () => Promise<ReadStamp>) {
  let version: number | undefined;
  let kept = 0;

  // A new version leaves every kept answer behind: start over.
  async function current() {
    const now = await stamp();

    if (now.version !== version) {
      version = now.version;
      kept = 0;
      await mount.clear();
    }

    return now;
  }

  return async function cached(
    request: Request,
    answer: () => Promise<Response>
  ): Promise<Response> {
    const url = new URL(request.url);

    if (request.method !== 'GET' || !CACHED.test(url.pathname)) return answer();

    const now = await current();
    // unstorage cuts keys at ? and reads / and : as separators.
    const key = encodeURIComponent(url.pathname + url.search);
    const raw = await mount.getItem(key);
    // unstorage parses JSON values on read; the text is what was kept.
    const hit = Option.filter(
      decodeKept(Predicate.isString(raw) ? raw : JSON.stringify(raw)),
      each => each.version === now.version && each.until === now.until
    );

    if (Option.isSome(hit))
      return new Response(hit.value.body, {
        headers: { 'Content-Type': 'application/json', 'X-Venda-Cache': 'hit' }
      });

    const response = await answer();

    if (response.status !== 200) return response;

    if (++kept > KEPT) {
      kept = 1;
      await mount.clear();
    }

    await mount.setItem(
      key,
      JSON.stringify({ ...now, body: await response.clone().text() })
    );

    return response;
  };
}
