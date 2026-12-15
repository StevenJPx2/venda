<script setup lang="ts">
import { useText } from '@venda/admin';
import type { CollectionSummary, IndexedEntry } from '@venda/contract';
import { entryLink } from '../entries';
import EntryBrowser from '../EntryBrowser.vue';
import EntryRow from '../EntryRow.vue';
import { dayText, rowStatus } from '../text';

// Posts and pages: whole-row links in the kind's order, each with its status;
// a dated entry shows its day beside its slug. New entries sit at the top.
const props = defineProps<{ collection: CollectionSummary }>();
const { t, locale } = useText();

const rowsOf = (items: ReadonlyArray<IndexedEntry>) =>
  items.map(entry => {
    const status = rowStatus(entry, t);

    return {
      ...entryLink(entry, props.collection),
      meta: [dayText(entry.publishedAt, locale()), entry.slug]
        .filter(Boolean)
        .join(' · '),
      state: status.state,
      status: status.label
    };
  });
</script>

<template>
  <EntryBrowser
    :collection="collection"
    :empty-title="t('content.list.empty-title')"
    :empty-description="t('content.list.empty-description')"
    :new-label="
      t(
        collection.kind === 'posts'
          ? 'content.list.new-post'
          : 'content.list.new-page'
      )
    "
  >
    <template #default="{ items, busy }">
      <div class="list-surface" :aria-busy="busy">
        <EntryRow
          v-for="row in rowsOf(items)"
          :key="row.slug"
          :to="row.to"
          :title="row.title"
          :meta="row.meta"
          :state="row.state"
          :status="row.status"
        />
      </div>
    </template>
  </EntryBrowser>
</template>
