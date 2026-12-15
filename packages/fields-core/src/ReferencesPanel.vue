<script setup lang="ts">
import { useText, type EntryEdit } from '@venda/admin';
import type { CollectionSummary, IndexedReference } from '@venda/contract';
import { onMounted, shallowRef, watch } from 'vue';
import { useEntryTitles } from './entries';

// The entries whose relations point to this one, drafts included.
const props = defineProps<{
  collection: CollectionSummary;
  edit: EntryEdit;
}>();
const { admin, titleOf, placeOf, loadCollections } = useEntryTitles();
const { t } = useText();
const references = shallowRef<ReadonlyArray<IndexedReference>>([]);

async function load() {
  references.value = await admin
    .request(
      admin.api.adminContent.references({
        params: { collection: props.collection.slug, slug: props.edit.slug }
      })
    )
    .catch(() => []);
}

onMounted(async () => {
  await loadCollections().catch(() => undefined);
  await load();
});

watch(() => props.edit.slug, load);
</script>

<template>
  <p v-if="references.length === 0" class="text-sm text-muted">
    {{ t('fields.references.empty') }}
  </p>

  <ul v-else class="grid gap-1 text-sm">
    <li
      v-for="reference in references"
      :key="`${reference.entry.collection}/${reference.entry.slug}/${reference.field}`"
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
