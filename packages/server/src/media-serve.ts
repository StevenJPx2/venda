// GET /api/media/:id/:name: a media file, public. A file can be replaced
// under its address, so caches keep it for an hour and then ask again with
// its ETag, which changes with each replacement. Files are sandboxed so an SVG on
// the admin's origin cannot run script. A Range header gets those bytes only:
// browsers play video that way, and Safari plays nothing without it.
// `?w=&h=&format=&q=` asks for a version of an image (core/media/variants.ts).
import { MediaNotFound } from '@venda/contract';
import type { Database } from '@venda/core/database';
import {
  readMedia,
  type ImageTransformer,
  type MediaStore,
  type ServedFile
} from '@venda/core/media';
import { Option, type Effect } from 'effect';

const PATH = /^\/api\/media\/([\w-]+)\/[^/]+$/;

type Found = Option.Option<ServedFile>;

export async function mediaResponse(
  request: Request,
  run: (
    effect: Effect.Effect<
      Found,
      unknown,
      Database | MediaStore | ImageTransformer
    >
  ) => Promise<Found>
): Promise<Response | undefined> {
  const url = new URL(request.url);
  const id = PATH.exec(url.pathname)?.[1];

  if (id === undefined || !['GET', 'HEAD'].includes(request.method))
    return undefined;

  const found = await run(readMedia(id, url.searchParams));

  return Option.match(found, {
    onNone: () => Response.json(new MediaNotFound({ id }), { status: 404 }),
    onSome: file => {
      if (request.headers.get('if-none-match') === file.etag)
        return new Response(null, {
          status: 304,
          headers: { ETag: file.etag }
        });

      const response = served(file, request.headers.get('range'));

      return request.method === 'HEAD'
        ? new Response(null, response)
        : response;
    }
  });
}

const RANGE = /^bytes=(\d*)-(\d*)$/;

/** The first and last byte a Range header asks for; none when it asks for no range we serve. */
function byteRange(header: string | null, size: number) {
  const [, first = '', last = ''] = RANGE.exec(header ?? '') ?? [];

  if (first === '' && last === '') return undefined;

  const start = first === '' ? Math.max(0, size - Number(last)) : Number(first);
  const end =
    first === '' || last === '' ? size - 1 : Math.min(Number(last), size - 1);

  return { start, end };
}

function served({ bytes, type, etag }: ServedFile, range: string | null) {
  const headers = new Headers({
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
    ETag: etag,
    'Access-Control-Allow-Origin': '*',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'X-Content-Type-Options': 'nosniff'
  });
  const wanted = byteRange(range, bytes.length);

  if (!wanted) return new Response(new Uint8Array(bytes), { headers });

  headers.set('Content-Range', `bytes */${bytes.length}`);

  if (wanted.start > wanted.end)
    return new Response(null, { status: 416, headers });

  headers.set(
    'Content-Range',
    `bytes ${wanted.start}-${wanted.end}/${bytes.length}`
  );

  return new Response(
    new Uint8Array(bytes.subarray(wanted.start, wanted.end + 1)),
    {
      status: 206,
      headers
    }
  );
}
