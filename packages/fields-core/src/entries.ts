// Entries of another collection, as relation inputs and the references panel
// name them: by their title field, or their slug when it is blank.
import { fieldLabel, useAdmin } from '@venda/admin';
import type { CollectionSummary, IndexedEntry } from '@venda/contract';
import { Predicate, type Schema } from 'effect';
import { onMounted, onUnmounted, shallowRef, watch } from 'vue';

const textOr = (value: Schema.Json | undefined, fallback: string) =>
  Predicate.isString(value) && value.trim() ? value : fallback;

export function useEntryTitles() {
  const admin = useAdmin();
  const collections = shallowRef(new Map<string, CollectionSummary>());
  const titles = shallowRef(new Map<string, string>());

  async function loadCollections() {
    const all = await admin.request(admin.api.adminContent.collections());

    collections.value = new Map(
      all.map(collection => [collection.slug, collection])
    );
  }

  /** Where an entry's field sits, in words: `Journal · Written by`. */
  const placeOf = (collection: string, key: string) => {
    const summary = collections.value.get(collection);
    const field = summary?.fields.find(each => each.key === key);

    return `${summary?.name ?? collection} · ${field ? fieldLabel(field) : key}`;
  };

  const titleOf = (
    entry: Pick<IndexedEntry, 'collection' | 'slug' | 'data'>
  ) => {
    const field = collections.value.get(entry.collection)?.titleField;

    return textOr(field ? entry.data[field] : undefined, entry.slug);
  };

  /** Keeps the entries' titles, so a slug shows as its title. */
  function remember(entries: ReadonlyArray<IndexedEntry>) {
    const next = new Map(titles.value);

    for (const entry of entries) next.set(entry.slug, titleOf(entry));

    titles.value = next;
  }

  /** Whether entries of `collection` are terms, which a picker may create. */
  const isTaxonomy = (collection: string | undefined) =>
    collection !== undefined &&
    collections.value.get(collection)?.kind === 'taxonomy';

  /** Collections whose entries have pages on the site. */
  const collectionsWithPages = () =>
    [...collections.value.values()].filter(collection => collection.path);

  return {
    admin,
    collectionsWithPages,
    titles,
    titleOf,
    placeOf,
    loadCollections,
    remember,
    isTaxonomy
  };
}

const SEARCH_PAUSE_MS = 200;

/**
 * A search box's term, and `find` run for it a moment after typing stops;
 * first with no term, once the collections are known.
 */
export function useEntrySearch(
  loadCollections: () => Promise<void>,
  find: (q: string) => Promise<void>
) {
  const search = shallowRef('');
  let pending: ReturnType<typeof setTimeout> | undefined;

  onMounted(async () => {
    await loadCollections().catch(() => undefined);
    await find('');
  });

  onUnmounted(() => clearTimeout(pending));

  watch(search, value => {
    clearTimeout(pending);
    pending = setTimeout(() => void find(value), SEARCH_PAUSE_MS);
  });

  return search;
}
