<script setup lang="ts">
import { slugOf } from '@venda/admin';
import { EntryRef } from '@venda/contract';
import { Schema } from 'effect';
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue';
import { useEntryTitles } from './entries';
import { tagsOf, textOf, type FieldProps } from './values';

// An entry of the collection the relation points to, or with `many`, several:
// found by searching that collection and shown by title. A slug that names no
// entry any more still shows, so it can be removed. In a taxonomy, a term not
// there yet can be created, and is published at once.
const props = defineProps<FieldProps>();
const emit = defineEmits<{
  'update:modelValue': [value: string | string[] | null];
}>();
const { admin, titles, loadCollections, remember, isTaxonomy } =
  useEntryTitles();
const creatable = computed(
  () => !props.readonly && isTaxonomy(props.field.to ?? undefined)
);

const SEARCH_PAUSE_MS = 200;
const search = shallowRef('');
const found = shallowRef<ReadonlyArray<string>>([]);
const failed = shallowRef('');
let pending: ReturnType<typeof setTimeout> | undefined;

const chosen = computed(() => {
  if (props.field.many) return tagsOf(props.modelValue);

  const slug = textOf(props.modelValue);

  return slug ? [slug] : [];
});

const items = computed(() =>
  [...new Set([...chosen.value, ...found.value])].map(slug => ({
    label: titles.value.get(slug) ?? slug,
    value: slug
  }))
);

async function find(q: string) {
  const collection = props.field.to;

  if (!collection) return;

  try {
    const page = await admin.request(
      admin.api.adminContent.entries({ params: { collection }, query: { q } })
    );

    remember(page.items);
    found.value = page.items.map(entry => entry.slug);
    failed.value = '';
  } catch {
    failed.value = `Could not read ${collection}.`;
  }
}

onMounted(async () => {
  await loadCollections().catch(() => undefined);
  await find('');
});

onUnmounted(() => clearTimeout(pending));

watch(search, value => {
  clearTimeout(pending);
  pending = setTimeout(() => void find(value), SEARCH_PAUSE_MS);
});

const chooseMany = (value: ReadonlyArray<string>) =>
  emit('update:modelValue', value.length ? [...value] : null);

const chooseOne = (value: string | null | undefined) =>
  emit('update:modelValue', value || null);

/** Publishes a new term in `collection`. */
async function addTerm(collection: string, slug: string, title: string) {
  const copy = await admin.request(
    admin.api.contentWrite.create({
      params: { collection },
      payload: { slug, data: { title: title.trim() } }
    })
  );

  await admin.request(
    admin.api.contentWrite.publish({
      params: Schema.decodeUnknownSync(EntryRef)({ collection, slug }),
      payload: { revision: copy.revision }
    })
  );
}

const choose = (slug: string) =>
  props.field.many ? chooseMany([...chosen.value, slug]) : chooseOne(slug);

/** A new term named `title`, published, then chosen. */
async function create(title: string) {
  const collection = props.field.to ?? '';
  const slug = slugOf(title);

  await addTerm(collection, slug, title).then(
    async () => {
      await find(title);
      choose(slug);
    },
    () => {
      failed.value = `Could not add "${title}" to ${collection}.`;
    }
  );
}
</script>

<template>
  <div class="grid gap-1">
    <USelectMenu
      v-if="field.many"
      v-model:search-term="search"
      :model-value="chosen"
      :items="items"
      value-key="value"
      multiple
      ignore-filter
      :create-item="creatable ? 'always' : false"
      :disabled="readonly"
      placeholder="Choose entries"
      class="w-full"
      @update:model-value="chooseMany"
      @create="create"
    />

    <USelectMenu
      v-else
      v-model:search-term="search"
      :model-value="chosen[0] ?? ''"
      :items="items"
      value-key="value"
      ignore-filter
      :create-item="creatable ? 'always' : false"
      :disabled="readonly"
      placeholder="Choose an entry"
      class="w-full"
      @update:model-value="chooseOne"
      @create="create"
    />

    <p v-if="failed" class="text-sm text-error">{{ failed }}</p>
  </div>
</template>
