<script setup lang="ts">
import { useText } from '@venda/admin';
import type { CollectionSummary, IndexedEntry } from '@venda/contract';
import { computed } from 'vue';
import { entryLink } from '../entries';
import EntryBrowser from '../EntryBrowser.vue';
import { tableColumns } from '../table';
import { cellText } from '../text';

// Records, terms and sections: a table whose columns are the collection's leading fields; the
// first cell names the entry and opens it.
const props = defineProps<{ collection: CollectionSummary }>();
const { t } = useText();
const table = computed(() => tableColumns(props.collection, t));

const NEW_LABEL = new Map([
  ['taxonomy', 'content.table.new-term'],
  ['sections', 'content.table.new-section']
]);

const rowsOf = (items: ReadonlyArray<IndexedEntry>) =>
  items.map(entry => ({
    ...entryLink(entry, props.collection),
    cells: table.value.columns.map(column =>
      cellText(entry.data[column.key], t)
    )
  }));
</script>

<template>
  <EntryBrowser
    :collection="collection"
    :empty-title="t('content.table.empty-title')"
    :empty-description="t('content.table.empty-description')"
    :new-label="t(NEW_LABEL.get(collection.kind) ?? 'content.table.new-record')"
  >
    <template #default="{ items, busy }">
      <div class="table-surface" :aria-busy="busy">
        <table class="records-table">
          <thead>
            <tr>
              <th scope="col">{{ table.entry }}</th>

              <th v-for="column in table.columns" :key="column.key" scope="col">
                {{ column.label }}
              </th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="row in rowsOf(items)" :key="row.slug">
              <th scope="row">
                <NuxtLink :to="row.to" class="records-link">{{
                  row.title
                }}</NuxtLink>
              </th>

              <td v-for="(value, index) in row.cells" :key="index">
                {{ value }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </EntryBrowser>
</template>
