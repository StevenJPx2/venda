<script setup lang="ts">
import { useAdminResource, useText, type EntryEdit } from '@venda/admin';
import type { CollectionSummary } from '@venda/contract';
import { onMounted, watch } from 'vue';
import { useEntryTitles } from './entries';

// The entries whose relations point to this one, drafts included.
const props = defineProps<{
  collection: CollectionSummary;
  edit: EntryEdit;
}>();
const { admin, titleOf, placeOf, loadCollections } = useEntryTitles();
const { t } = useText();
const references = useAdminResource(() =>
  admin.request(
    admin.api.adminContent.references({
      params: { collection: props.collection.slug, slug: props.edit.slug }
    })
  )
);

onMounted(async () => {
  await loadCollections().catch(() => undefined);
  await references.reload();
});

watch(
  () => props.edit.slug,
  () => void references.reload()
);
</script>

<template>
  <p v-if="references.error.value" role="alert" class="text-sm text-error">
    {{ references.error.value }}
  </p>

  <p v-else-if="references.data.value?.length === 0" class="text-sm text-muted">
    {{ t('fields.references.empty') }}
  </p>

  <ul v-else-if="references.data.value" class="grid gap-1 text-sm">
    <li
      v-for="reference in references.data.value"
      :key="`${
        reference.entry.collection
      }/${reference.entry.slug}/${reference.field}`"
    >
      <ULink
        :to="`/content/${reference.entry.collection}/${reference.entry.slug}`"
        class="font-medium"
      >
        {{ titleOf(reference.entry) }}
      </ULink>

      <span class="block text-xs text-muted">
        {{ placeOf(reference.entry.collection, reference.field) }}
      </span>
    </li>
  </ul>
</template>
