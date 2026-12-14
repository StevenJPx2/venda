// Each entry's page on the site: its collection's `path` with the slug in it,
// and for a translation, the locale first (`/fr/journal/hello`).
import { translationOf } from '@venda/content';
import { Effect, Option } from 'effect';
import { modelOf } from './tables';

/** The page for `slug` under `pattern`, in `locale` when it is not the site's default. */
function pathOf(
  pattern: string | undefined,
  slug: string,
  prefix: string | undefined
) {
  if (pattern === undefined) return null;

  const path = pattern.replaceAll(':slug', slug);

  if (prefix === undefined) return path;

  return path === '/' ? `/${prefix}` : `/${prefix}${path}`;
}

/** Each collection's path pattern, read once per collection. */
const pathPatterns = Effect.fnUntraced(function* (
  collections: Iterable<string>
) {
  const patterns = new Map<string, string | undefined>();

  for (const collection of new Set(collections))
    patterns.set(
      collection,
      Option.getOrUndefined(yield* modelOf(collection))?.path
    );

  return patterns;
});

interface Placed {
  readonly collection: string;
  readonly slug: string;
  readonly locale?: string;
}

/** The entries with `path` set; `fallback` is the site's default locale, which takes no prefix. */
export const withPaths = Effect.fnUntraced(function* <E extends Placed>(
  entries: ReadonlyArray<E>,
  fallback: string | undefined
) {
  const patterns = yield* pathPatterns(entries.map(entry => entry.collection));

  return entries.map(entry => {
    // A translation read on its own (a preview, a reference) has its locale in its slug.
    const own =
      entry.locale === undefined ? translationOf(entry.slug) : undefined;
    const locale = own?.locale ?? entry.locale;

    return {
      ...entry,
      path: pathOf(
        patterns.get(entry.collection),
        own?.base ?? entry.slug,
        locale === fallback ? undefined : locale
      )
    };
  });
});
