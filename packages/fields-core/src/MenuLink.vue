<script setup lang="ts">
import { useAdminResource, useText } from '@venda/admin';
import { computed, shallowRef } from 'vue';
import { useEntrySearch, useEntryTitles } from './entries';

// Where a menu item goes: a page found by searching the collections that have
// pages (kept as `<collection>/<slug>`), or an address typed in.
const props = defineProps<{ modelValue: string; readonly: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
const { admin, titleOf, loadCollections, collectionsWithPages } =
  useEntryTitles();

const { t } = useText();

const PER_COLLECTION = 6;
const query = shallowRef('');
const searched = useAdminResource(async () => {
  const pages = await Promise.all(
    collectionsWithPages().map(async collection => {
      const page = await admin.request(
        admin.api.adminContent.entries({
          params: { collection: collection.slug },
          query: { q: query.value }
        })
      );

      return page.items.slice(0, PER_COLLECTION).map(entry => ({
        label: `${titleOf(entry)} · ${collection.name}`,
        value: `${entry.collection}/${entry.slug}`
      }));
    })
  );

  return pages.flat();
});
const found = computed(() => searched.data.value ?? []);

async function find(q: string) {
  query.value = q;
  await searched.reload();
}

const items = computed(() => {
  const known = found.value.some(item => item.value === props.modelValue);

  return known || !props.modelValue
    ? [...found.value]
    : [{ label: props.modelValue, value: props.modelValue }, ...found.value];
});

const search = useEntrySearch(loadCollections, find);
</script>

<template>
  <div class="grid gap-1">
    <USelectMenu
      v-model:search-term="search"
      :model-value="modelValue"
      :items="items"
      value-key="value"
      ignore-filter
      create-item="always"
      :disabled="readonly"
      :placeholder="t('fields.menu.link-placeholder')"
      class="w-full"
      @update:model-value="(value: string) => emit('update:modelValue', value)"
      @create="(value: string) => emit('update:modelValue', value.trim())"
    />

    <p v-if="searched.error.value" role="alert" class="text-sm text-error">
      {{ searched.error.value }}
    </p>
  </div>
</template>
