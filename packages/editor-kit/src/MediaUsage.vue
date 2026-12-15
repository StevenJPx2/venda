<script setup lang="ts">
import { useAdmin, useAdminResource, useText } from '@venda/admin';
import type { IndexedEntry, MediaItem } from '@venda/contract';
import { Predicate } from 'effect';
import { onMounted, watch } from 'vue';

// The entries that use a file, by its address in their file or saved edits.
const props = defineProps<{ item: MediaItem }>();
const used = defineModel<ReadonlyArray<IndexedEntry>>({ required: true });
const admin = useAdmin();
const { t } = useText();
const usage = useAdminResource(() =>
  admin.request(admin.api.media.usage({ params: { id: props.item.id } }))
);

onMounted(usage.reload);

watch(usage.data, entries => {
  if (entries) used.value = entries;
});

const titleOf = (entry: IndexedEntry) => {
  const title = entry.data.title;

  return Predicate.isString(title) && title.trim() ? title : entry.slug;
};
</script>

<template>
  <section class="grid gap-1" :aria-label="t('kit.usage.title')">
    <h3 class="text-sm font-medium">{{ t('kit.usage.title') }}</h3>

    <p v-if="usage.error.value" role="alert" class="text-sm text-error">
      {{ usage.error.value }}
    </p>

    <p v-else-if="used.length === 0" class="text-sm text-muted">
      {{ t('kit.usage.none') }}
    </p>

    <ul v-else class="grid gap-1 text-sm">
      <li v-for="entry in used" :key="`${entry.collection}/${entry.slug}`">
        <ULink
          :to="`/content/${entry.collection}/${entry.slug}`"
          class="font-medium"
        >
          {{ titleOf(entry) }}
        </ULink>

        <span class="text-xs text-muted">
          {{ t('kit.usage.in', { collection: entry.collection }) }}</span
        >
      </li>
    </ul>
  </section>
</template>
