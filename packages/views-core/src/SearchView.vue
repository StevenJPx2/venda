<script setup lang="ts">
import { useAdmin, useAdminResource, useText } from '@venda/admin';
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue';
import { entryLink } from './entries';
import EntryRow from './EntryRow.vue';
import EntrySearch from './EntrySearch.vue';
import { rowStatus } from './text';

// Every collection at once: type to find entries by their words or slug.
// Each hit says which collection it is in and opens its entry.
const PAUSE_MS = 200;
const admin = useAdmin();
const { t } = useText();
const search = shallowRef('');
const collections = useAdminResource(() =>
  admin.request(admin.api.adminContent.collections())
);
const hits = useAdminResource(() =>
  search.value.trim()
    ? admin.request(
        admin.api.adminContent.search({ query: { q: search.value } })
      )
    : Promise.resolve([])
);
let pending: ReturnType<typeof setTimeout> | undefined;

watch(search, value => {
  clearTimeout(pending);
  pending = setTimeout(hits.reload, value ? PAUSE_MS : 0);
});

onMounted(collections.reload);

onUnmounted(() => clearTimeout(pending));

const rows = computed(() =>
  (hits.data.value ?? []).flatMap(entry => {
    const collection = collections.data.value?.find(
      each => each.slug === entry.collection
    );
    const status = rowStatus(entry, t);

    return collection
      ? [
          {
            ...entryLink(entry, collection),
            key: `${entry.collection}/${entry.slug}`,
            meta: `${collection.name} · ${entry.slug}`,
            state: status.state,
            status: status.label
          }
        ]
      : [];
  })
);

function searchNow() {
  clearTimeout(pending);
  void hits.reload();
}
</script>

<template>
  <AdminScreenHeader :title="t('content.search.title')" />

  <div class="entry-browser-bar">
    <EntrySearch
      v-model="search"
      :loading="hits.busy.value"
      @submit="searchNow"
    />
  </div>

  <AdminFeedback
    :busy="false"
    :error="hits.error.value || collections.error.value"
    :empty="Boolean(search.trim()) && !hits.busy.value && rows.length === 0"
    :title="t('content.search.empty-title')"
    :description="t('content.search.empty-description')"
    @retry="searchNow"
  />

  <div class="list-surface" :aria-busy="hits.busy.value">
    <EntryRow
      v-for="row in rows"
      :key="row.key"
      :to="row.to"
      :title="row.title"
      :meta="row.meta"
      :state="row.state"
      :status="row.status"
    />
  </div>
</template>
