// GET /api/sitemap.xml and /api/robots.txt: files for search engines, which a
// site serves at its own root (@venda/nuxt's `sitemap` option proxies them).
// The sitemap is a 404 until site.ts has the site's address.
import type { Database } from '@venda/core/database';
import { robotsTxt, sitemapXml } from '@venda/core/content';
import { Effect, Option } from 'effect';

type Found = Option.Option<string>;

const FILES = new Map([
  ['/api/sitemap.xml', { effect: sitemapXml, type: 'application/xml' }],
  [
    '/api/robots.txt',
    { effect: Effect.map(robotsTxt, Option.some), type: 'text/plain' }
  ]
]);

export async function siteFileResponse(
  request: Request,
  run: (effect: Effect.Effect<Found, unknown, Database>) => Promise<Found>
): Promise<Response | undefined> {
  const file = FILES.get(new URL(request.url).pathname);

  if (file === undefined || request.method !== 'GET') return undefined;

  const text = await run(file.effect);

  return Option.match(text, {
    onNone: () =>
      new Response('Set the site address in Settings > General first.\n', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      }),
    onSome: body =>
      new Response(body, {
        headers: {
          'Content-Type': `${file.type}; charset=utf-8`,
          'Cache-Control': 'public, max-age=3600',
          'Access-Control-Allow-Origin': '*'
        }
      })
  });
}
