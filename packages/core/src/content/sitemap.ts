// Files for search engines, served beside the API: sitemap.xml lists the
// published pages of collections with a path (translations with their
// languages as alternates, entries an seo field marks noindex left out), and
// robots.txt names the paths site.ts hides and the sitemap. Both need the
// site's address, which they are absolute to (docs/plans/step-7-site-structure.md).
import { translationOf } from '@venda/content';
import { asc } from 'drizzle-orm';
import { DateTime, Effect, Option, Predicate, Schema } from 'effect';
import { Database } from '../database';
import { fieldKeys } from './field-keys';
import { withPaths } from './paths';
import { published } from './read';
import { contentCollections, contentEntries } from './schema';
import { siteSettings } from './site';
import { decodeJson, modelOf } from './tables';

// A sitemap holds 50,000 addresses at most.
const SITEMAP_URLS = 50_000;

interface Page {
  readonly collection: string;
  readonly slug: string;
  readonly path: string | null;
  readonly lastmod: string | null;
  readonly hidden: boolean;
}

const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const decodeSeo = Schema.decodeUnknownOption(
  Schema.Record(
    Schema.String,
    Schema.Union([
      Schema.Struct({ noindex: Schema.optionalKey(Schema.Boolean) }),
      Schema.Json
    ])
  )
);

/** Whether an seo field of the entry says noindex. */
const noindex = (dataJson: string, keys: ReadonlyArray<string>) =>
  Option.match(Option.flatMap(decodeJson(dataJson), decodeSeo), {
    onNone: () => false,
    onSome: data =>
      keys.some(key => {
        const seo = data[key];

        return Predicate.hasProperty(seo, 'noindex') && seo.noindex === true;
      })
  });

/** The published pages of one collection, with their paths. */
const pagesOf = Effect.fnUntraced(function* (
  collection: string,
  now: string,
  fallback: string | undefined
) {
  const db = yield* Database;
  const seoKeys = (yield* fieldKeys([collection], 'seo')).get(collection) ?? [];
  const rows = yield* db
    .select({
      slug: contentEntries.slug,
      publishedAt: contentEntries.publishedAt,
      dataJson: contentEntries.dataJson
    })
    .from(contentEntries)
    .where(published(collection, now))
    .orderBy(asc(contentEntries.slug));
  const placed = yield* withPaths(
    rows.map(row => ({ collection, slug: row.slug })),
    fallback
  );

  return placed.map((each, index): Page => ({
    ...each,
    lastmod: rows[index]?.publishedAt ?? null,
    hidden: noindex(rows[index]?.dataJson ?? '{}', seoKeys)
  }));
});

const baseOf = (slug: string) => translationOf(slug)?.base ?? slug;

function urlXml(
  page: Page,
  alternates: ReadonlyArray<Page>,
  site: string,
  fallback: string
) {
  const loc = (each: Page) => escape(`${site}${each.path ?? ''}`);
  const links = alternates.map(
    each =>
      `<xhtml:link rel="alternate" hreflang="${escape(translationOf(each.slug)?.locale ?? fallback)}" href="${loc(each)}"/>`
  );

  return [
    '<url>',
    `<loc>${loc(page)}</loc>`,
    ...(page.lastmod ? [`<lastmod>${escape(page.lastmod)}</lastmod>`] : []),
    ...(alternates.length > 1 ? links : []),
    '</url>'
  ].join('');
}

/** sitemap.xml, or none while site.ts has no address. */
export const sitemapXml = Effect.gen(function* () {
  const site = yield* siteSettings;

  if (!site.url) return Option.none<string>();

  const db = yield* Database;
  const now = DateTime.formatIso(yield* DateTime.now);
  const collections = yield* db
    .select({ slug: contentCollections.slug })
    .from(contentCollections)
    .orderBy(asc(contentCollections.slug));
  const pages: Page[] = [];

  for (const { slug } of collections) {
    const model = Option.getOrUndefined(yield* modelOf(slug));

    if (model?.path !== undefined)
      pages.push(...(yield* pagesOf(slug, now, site.locales?.[0])));
  }

  const shown = pages
    .filter(page => page.path !== null && !page.hidden)
    .slice(0, SITEMAP_URLS);
  const base = site.url.replace(/\/+$/, '');
  // An entry and its translations, each listing all of them.
  const groupOf = (page: Page) => `${page.collection}/${baseOf(page.slug)}`;
  const groups = new Map<string, Page[]>();

  for (const page of shown)
    groups.set(groupOf(page), [...(groups.get(groupOf(page)) ?? []), page]);

  return Option.some(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      // The default language's pages are untranslated; x-default without locales.
      ...shown.map(page =>
        urlXml(
          page,
          groups.get(groupOf(page)) ?? [],
          base,
          site.locales?.[0] ?? 'x-default'
        )
      ),
      '</urlset>',
      ''
    ].join('\n')
  );
});

/** robots.txt: the paths site.ts hides, and the sitemap when the site has an address. */
export const robotsTxt = Effect.map(siteSettings, site => {
  const hidden = site.robots ?? [];
  const base = site.url?.replace(/\/+$/, '');

  return [
    'User-agent: *',
    ...(hidden.length ? hidden.map(path => `Disallow: ${path}`) : ['Allow: /']),
    ...(base ? ['', `Sitemap: ${base}/sitemap.xml`] : []),
    ''
  ].join('\n');
});
