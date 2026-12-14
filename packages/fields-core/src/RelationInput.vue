<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue';
import { useEntryTitles } from './entries';
import { tagsOf, textOf, type FieldProps } from './values';

// An entry of the collection the relation points to, or with `many`, several:
// found by searching that collection and shown by title. A slug that names no
// entry any more still shows, so it can be removed.
const props = defineProps<FieldProps>();
const emit = defineEmits<{
  'update:modelValue': [value: string | string[] | null];
}>();
const { admin, titles, loadCollections, remember } = useEntryTitles();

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
      :disabled="readonly"
      placeholder="Choose entries"
      class="w-full"
      @update:model-value="chooseMany"
    />

    <USelectMenu
      v-else
      v-model:search-term="search"
      :model-value="chosen[0] ?? ''"
      :items="items"
      value-key="value"
      ignore-filter
      :disabled="readonly"
      placeholder="Choose an entry"
      class="w-full"
      @update:model-value="chooseOne"
    />

    <p v-if="failed" class="text-sm text-error">{{ failed }}</p>
  </div>
</template>
