// GET /api/media/:id/:name: a media file, public. Ids are random and never
// reused, so caches keep a file for a year. Files are sandboxed so an SVG on
// the admin's origin cannot run script.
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
    onSome: file => served(file.bytes, file.type)
  });
}

const served = (bytes: Uint8Array, type: string) =>
  new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff'
    }
  });
