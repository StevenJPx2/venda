import { toValue, type MaybeRefOrGetter } from 'vue';
import {
  useAsyncData,
  useHead,
  useRequestURL,
  useRuntimeConfig,
  useSeoMeta,
  useState
} from '#imports';
import type { AsyncData, NuxtError } from 'nuxt/app';
import type {
  VendaCollectionOptions,
  VendaComment,
  VendaNewComment,
  VendaEntry,
  VendaEntryOptions,
  VendaListOptions,
  VendaReference,
  VendaSeo,
  VendaSite
} from '../types';
import {
  collectionKey,
  contentUrl,
  EDITING_KEY,
  entryQuery,
  optionsKey,
  isNotFound,
  sortAndLimit
} from '../utils';

function useApiBase(): string {
  const apiBase = useRuntimeConfig().public.venda?.apiBase;

  if (!apiBase)
    throw new Error(
      '[@venda/nuxt] Missing `venda.apiBase`. Set it in nuxt.config or NUXT_PUBLIC_VENDA_API_BASE.'
    );

  return apiBase;
}

/**
 * Low-level fetchers for use outside components (server routes, plugins, custom
 * `useAsyncData` calls). Missing collections/entries reject with a 404 error.
 */
export function useVenda() {
  const apiBase = useApiBase();

  return {
    list: <TData = Record<string, unknown>>(
      collection: string,
      options: VendaListOptions = {}
    ) =>
      $fetch<VendaEntry<TData>[]>(contentUrl(apiBase, collection), {
        query: entryQuery(options)
      }),
    get: <TData = Record<string, unknown>>(
      collection: string,
      slug: string,
      options: VendaEntryOptions = {}
    ) =>
      $fetch<VendaEntry<TData>>(contentUrl(apiBase, collection, slug), {
        query: entryQuery(options)
      }),
    /** Published entries whose relations point to this one. */
    references: <TData = Record<string, unknown>>(
      collection: string,
      slug: string
    ) =>
      $fetch<VendaReference<TData>[]>(
        `${contentUrl(apiBase, collection, slug)}/references`
      ),
    preview: <TData = Record<string, unknown>>(token: string) =>
      $fetch<VendaEntry<TData>>(
        `${apiBase.replace(/\/+$/, '')}/preview/${encodeURIComponent(token)}`
      )
  };
}

/**
 * Published entries of a collection. SSR-safe; `data` defaults to `[]` and a
 * missing collection is reported through `error`.
 */
export function useVendaCollection<TData = Record<string, unknown>>(
  collection: MaybeRefOrGetter<string>,
  options: VendaCollectionOptions<TData> = {}
): AsyncData<VendaEntry<TData>[], NuxtError<unknown> | undefined> {
  const { list } = useVenda();

  return useAsyncData(
    () => collectionKey(toValue(collection), options),
    async () => {
      // Sorting happens here, after the read, so a sorted list asks the API
      // for its widest page (500, the contract maximum) and keeps the
      // limit's worth after sorting. Without a sort, the limit and cursor
      // go to the API as asked.
      const fetched = await list<TData>(toValue(collection), {
        expand: options.expand,
        locale: options.locale,
        where: options.where,
        cursor: options.cursor,
        limit: options.sortBy ? 500 : options.limit
      });

      return sortAndLimit(fetched, options);
    },
    { default: () => [] as VendaEntry<TData>[] }
  );
}

/**
 * A single published entry. Resolves to `null` when the entry does not exist
 * or is a draft, so pages can render a 404; other failures surface on `error`.
 */
export function useVendaEntry<TData = Record<string, unknown>>(
  collection: MaybeRefOrGetter<string>,
  slug: MaybeRefOrGetter<string>,
  options: VendaEntryOptions = {}
): AsyncData<VendaEntry<TData> | null, NuxtError<unknown> | undefined> {
  const { get } = useVenda();

  return useAsyncData(
    () =>
      `venda:${toValue(collection)}/${toValue(slug)}:${optionsKey(options)}`,
    async () => {
      try {
        return await get<TData>(toValue(collection), toValue(slug), options);
      } catch (error) {
        if (isNotFound(error)) return null;

        throw error;
      }
    },
    { default: () => null }
  );
}

/**
 * An entry's latest saved edits, from the token in a preview link (the
 * collection's `previewUrl`). Resolves to `null` when there is no token or
 * it expired.
 */
export function useVendaPreview<TData = Record<string, unknown>>(
  token: MaybeRefOrGetter<string | null | undefined>
): AsyncData<VendaEntry<TData> | null, NuxtError<unknown> | undefined> {
  const { preview } = useVenda();
  // <VendaEdit> marks fields while a preview's entry is shown.
  const editing = useState(EDITING_KEY, () => false);

  return useAsyncData(
    () => `venda:preview:${toValue(token) ?? ''}`,
    async () => {
      const value = toValue(token);

      if (!value) return null;

      try {
        const entry = await preview<TData>(value);

        editing.value = true;

        return entry;
      } catch (error) {
        if (isNotFound(error)) return null;

        throw error;
      }
    },
    { default: () => null }
  );
}

/**
 * The site's settings from site.ts: name, description, logo, links and theme.
 * Sets `--venda-accent` on the page and `data-venda-mode` on <html>, so a
 * site's CSS can follow them.
 */
export function useVendaSite(): AsyncData<
  VendaSite | undefined,
  NuxtError<unknown> | undefined
> {
  const apiBase = useApiBase().replace(/\/+$/, '');
  const site = useAsyncData('venda:site', () =>
    $fetch<VendaSite>(`${apiBase}/site`)
  );

  useHead(() => {
    const theme = site.data.value?.theme;

    return {
      htmlAttrs: { 'data-venda-mode': theme?.mode ?? 'system' },
      style: theme?.accent
        ? [
            {
              key: 'venda-accent',
              textContent: `:root{--venda-accent:${theme.accent}}`
            }
          ]
        : []
    };
  });

  return site;
}

const textOr = (value: unknown, fallback?: string) =>
  typeof value === 'string' && value ? value : fallback;

/** The entry's seo field, or none. */
function seoOf(entry: VendaEntry | null | undefined, field: string): VendaSeo {
  const value = entry?.data[field];

  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as VendaSeo)
    : {};
}

/**
 * Sets the page's title, description, Open Graph tags, robots and canonical
 * link from an entry's seo field (`seo` unless `field` says), falling back
 * to its `title` and, for the canonical link, its page on this site.
 */
export function useVendaSeo(
  entry: MaybeRefOrGetter<VendaEntry | null | undefined>,
  options: { field?: string } = {}
): void {
  const origin = useRequestURL().origin;
  const field = options.field ?? 'seo';
  const seo = () => seoOf(toValue(entry), field);
  const title = () => textOr(seo().title, textOr(toValue(entry)?.data.title));
  const description = () => textOr(seo().description);

  useSeoMeta({
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogImage: () => textOr(seo().image),
    robots: () => (seo().noindex ? 'noindex' : undefined)
  });

  useHead(() => {
    const path = toValue(entry)?.path;
    const href = textOr(seo().canonical, path ? `${origin}${path}` : undefined);

    return { link: href ? [{ rel: 'canonical', href }] : [] };
  });
}

/**
 * An entry's approved comments, oldest first, and `post` for a reader's new
 * one, which waits for approval in the admin. Comments are open on published
 * entries of collections whose model has `comments: true`.
 */
export function useVendaComments(
  collection: MaybeRefOrGetter<string>,
  slug: MaybeRefOrGetter<string>
): {
  comments: AsyncData<VendaComment[], NuxtError<unknown> | undefined>;
  post: (comment: VendaNewComment) => Promise<{ status: 'pending' }>;
} {
  const apiBase = useApiBase();
  const url = () =>
    `${contentUrl(apiBase, toValue(collection), toValue(slug))}/comments`;
  const comments = useAsyncData(
    () => `venda:comments:${toValue(collection)}/${toValue(slug)}`,
    () => $fetch<VendaComment[]>(url()),
    { default: () => [] }
  );

  const post = (comment: VendaNewComment) =>
    $fetch<{ status: 'pending' }>(url(), { method: 'POST', body: comment });

  return { comments, post };
}
