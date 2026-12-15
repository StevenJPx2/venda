<script setup lang="ts">
import { useText } from '@venda/admin';
import type { MediaItem } from '@venda/contract';
import { computed, onMounted, shallowRef } from 'vue';
import MediaBulkBar from './MediaBulkBar.vue';
import MediaDetails from './MediaDetails.vue';
import MediaTile from './MediaTile.vue';
import MediaToolbar from './MediaToolbar.vue';
import { useMediaLibrary } from './media';

// Uploaded files as a grid: upload, search, filter by folder and kind, and
// pick one. On its screen a file opens its details, and Select picks several
// to move or delete; in an image field a file is chosen.
const props = defineProps<{ choosing?: boolean }>();
const emit = defineEmits<{ choose: [item: MediaItem] }>();
const library = useMediaLibrary();
const { t } = useText();
const selected = shallowRef<MediaItem>();
const selecting = shallowRef(false);
const marked = shallowRef(new Set<string>());
const list = computed(() => library.items.data.value?.items ?? []);

onMounted(library.reload);

function toggle(item: MediaItem) {
  const next = new Set(marked.value);

  if (!next.delete(item.id)) next.add(item.id);

  marked.value = next;
}

function open(item: MediaItem) {
  if (props.choosing) emit('choose', item);
  else if (selecting.value) toggle(item);
  else selected.value = item;
}

function select(on: boolean) {
  selecting.value = on;
  marked.value = new Set();
}
</script>

<template>
  <MediaToolbar
    :library="library"
    :choosing="choosing"
    :selecting="selecting"
    @select="select"
  />

  <MediaBulkBar
    v-if="selecting"
    :ids="[...marked]"
    :library="library"
    @all="marked = new Set(list.map(item => item.id))"
    @done="select(false)"
  />

  <p
    v-if="library.action.error.value"
    role="alert"
    class="mt-2 text-sm text-error"
  >
    {{ library.action.error.value }}
  </p>

  <AdminFeedback
    :busy="false"
    :error="library.items.error.value"
    :empty="!library.items.busy.value && list.length === 0"
    :title="t('kit.library.empty-title')"
    :description="t('kit.library.empty-description')"
    @retry="library.items.reload"
  />

  <ul class="media-grid" :aria-busy="library.items.busy.value">
    <li v-for="item in list" :key="item.id">
      <MediaTile
        :item="item"
        :selecting="selecting"
        :marked="marked.has(item.id)"
        @open="open(item)"
      />
    </li>
  </ul>

  <MediaDetails
    v-if="selected"
    :item="selected"
    :library="library"
    @close="selected = undefined"
  />
</template>
