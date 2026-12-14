import { toValue, type MaybeRefOrGetter } from 'vue';
import { useAsyncData, useRuntimeConfig } from '#imports';
import type { AsyncData, NuxtError } from 'nuxt/app';
import type {
  VendaCollectionOptions,
  VendaEntry,
  VendaEntryOptions,
  VendaReference
} from '../types';
import {
  collectionKey,
  contentUrl,
  expandQuery,
  isNotFound,
  shapeEntries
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
      options: VendaEntryOptions = {}
    ) =>
      $fetch<VendaEntry<TData>[]>(contentUrl(apiBase, collection), {
        query: expandQuery(options.expand)
      }),
    get: <TData = Record<string, unknown>>(
      collection: string,
      slug: string,
      options: VendaEntryOptions = {}
    ) =>
      $fetch<VendaEntry<TData>>(contentUrl(apiBase, collection, slug), {
        query: expandQuery(options.expand)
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
    async () =>
      shapeEntries(await list<TData>(toValue(collection), options), options),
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
      `venda:${toValue(collection)}/${toValue(slug)}:${options.expand?.join(',') ?? ''}`,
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

  return useAsyncData(
    () => `venda:preview:${toValue(token) ?? ''}`,
    async () => {
      const value = toValue(token);

      if (!value) return null;

      try {
        return await preview<TData>(value);
      } catch (error) {
        if (isNotFound(error)) return null;

        throw error;
      }
    },
    { default: () => null }
  );
}
