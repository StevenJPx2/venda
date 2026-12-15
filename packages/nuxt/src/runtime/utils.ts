// Addresses, cache keys and the client-side sorting a site's reads apply.
import type {
  VendaCollectionOptions,
  VendaEntry,
  VendaEntryOptions,
  VendaListOptions
} from './types';

/** `useState` key: true while a preview link's entry is shown. */
export const EDITING_KEY = 'venda:editing';

/** The admin beside the API: `https://cms.example.com/api` → `https://cms.example.com/admin`. */
export const adminUrlOf = (apiBase: string) =>
  `${apiBase.replace(/\/+$/, '').replace(/\/api$/, '')}/admin`;

/** The admin's editor for an entry, opened at one field. */
export const editUrl = (
  adminUrl: string,
  collection: string,
  slug: string,
  field: string
) =>
  `${adminUrl.replace(/\/+$/, '')}/content/${encodeURIComponent(collection)}/${encodeURIComponent(slug)}?field=${encodeURIComponent(field)}`;

/** Joins the configured API base and a content path without doubling slashes. */
export function contentUrl(
  apiBase: string,
  collection: string,
  slug?: string
): string {
  const base = apiBase.replace(/\/+$/, '');
  const path = [collection, slug]
    .filter((part): part is string => Boolean(part))
    .map(encodeURIComponent)
    .join('/');
  return `${base}/content/${path}`;
}

/** The query that asks for related entries and a language, or neither. */
const whereText = (where: Record<string, string> | undefined) =>
  Object.entries(where ?? {})
    .map(([field, slug]) => `${field}:${slug}`)
    .join(',');

export const entryQuery = ({
  expand,
  locale,
  where,
  limit,
  cursor
}: VendaListOptions): Record<string, string> =>
  Object.fromEntries(
    [
      ['expand', expand?.join(',') ?? ''],
      ['locale', locale ?? ''],
      ['where', whereText(where)],
      ['limit', limit === undefined ? '' : String(limit)],
      ['cursor', cursor ?? '']
    ].filter(([, value]) => value)
  );

/** The part of a cache key that the entry options change. */
export const optionsKey = ({ expand, locale, where }: VendaEntryOptions) =>
  `${expand?.join(',') ?? ''}:${locale ?? ''}:${whereText(where)}`;

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;

  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

/** Applies client-side sorting and limiting; the API itself returns newest-first. */
export function sortAndLimit<TData>(
  entries: VendaEntry<TData>[],
  options: VendaCollectionOptions<TData> = {}
): VendaEntry<TData>[] {
  const { sortBy, order = 'asc', limit } = options;
  let sorted = [...entries];

  if (sortBy) {
    const direction = order === 'desc' ? -1 : 1;
    sorted.sort((a, b) => {
      const result = compare(a.data[sortBy], b.data[sortBy]);
      // Entries missing the field always sort last, whatever the direction.
      const aMissing = a.data[sortBy] === undefined || a.data[sortBy] === null;
      const bMissing = b.data[sortBy] === undefined || b.data[sortBy] === null;
      return aMissing || bMissing ? result : result * direction;
    });
  }

  if (typeof limit === 'number' && limit >= 0) sorted = sorted.slice(0, limit);

  return sorted;
}

/** Stable, option-aware cache key so SSR payloads and client hydration match. */
export function collectionKey<TData>(
  collection: string,
  options: VendaCollectionOptions<TData> = {}
): string {
  return [
    'venda',
    collection,
    options.sortBy ?? '',
    options.order ?? '',
    options.limit ?? '',
    options.cursor ?? '',
    optionsKey(options)
  ].join(':');
}

export function isNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const { statusCode, status } = error as {
    statusCode?: number;
    status?: number;
  };
  return statusCode === 404 || status === 404;
}
