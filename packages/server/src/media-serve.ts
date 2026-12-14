// GET /api/media/:id/:name: a media file, public. Ids are random and never
// reused, so caches keep a file for a year. Files are sandboxed so an SVG on
// the admin's origin cannot run script. A Range header gets those bytes only:
// browsers play video that way, and Safari plays nothing without it.
import { readMedia } from '@venda/core/media';
import { MediaNotFound } from '@venda/contract';
import { Option, type Effect } from 'effect';
import type { Database } from '@venda/core/database';
import type { MediaStore } from '@venda/core/media';

const PATH = /^\/api\/media\/([\w-]+)\/[^/]+$/;

type Found = Option.Option<{
  readonly bytes: Uint8Array;
  readonly type: string;
}>;

export async function mediaResponse(
  request: Request,
  run: (
    effect: Effect.Effect<Found, unknown, Database | MediaStore>
  ) => Promise<Found>
): Promise<Response | undefined> {
  const id = PATH.exec(new URL(request.url).pathname)?.[1];

  if (id === undefined || request.method !== 'GET') return undefined;

  const found = await run(readMedia(id));

  return Option.match(found, {
    onNone: () => Response.json(new MediaNotFound({ id }), { status: 404 }),
    onSome: file => served(file.bytes, file.type, request.headers.get('range'))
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

function served(bytes: Uint8Array, type: string, range: string | null) {
  const headers = new Headers({
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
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
