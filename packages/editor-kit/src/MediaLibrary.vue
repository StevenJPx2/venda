<script setup lang="ts">
import type { MediaItem } from '@venda/contract';
import { computed, onMounted, shallowRef } from 'vue';
import MediaDetails from './MediaDetails.vue';
import { isImage, useMediaLibrary } from './media';

// Uploaded files as a grid: upload, search by name, and pick one. On its
// screen a file opens its details; in an image field it is chosen.
const props = defineProps<{ choosing?: boolean }>();
const emit = defineEmits<{ choose: [item: MediaItem] }>();
const library = useMediaLibrary();
const picker = shallowRef<HTMLInputElement>();
const selected = shallowRef<MediaItem>();
const list = computed(() => library.items.data.value?.items ?? []);

onMounted(library.items.reload);

function picked(event: Event) {
  const input = event.target;

  if (!(input instanceof HTMLInputElement) || !input.files) return;

  void library.upload([...input.files]);
  input.value = '';
}

function open(item: MediaItem) {
  if (props.choosing) emit('choose', item);
  else selected.value = item;
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UInput
      v-model="library.search.value"
      icon="i-lucide-search"
      placeholder="Search by name"
      aria-label="Search media"
      class="min-w-56 flex-1"
      @update:model-value="library.items.reload"
    />

    <UButton
      label="Upload"
      icon="i-lucide-upload"
      :loading="library.action.busy.value"
      @click="picker?.click()"
    />

    <input
      ref="picker"
      type="file"
      multiple
      accept="image/*,application/pdf,audio/*,video/*"
      class="hidden"
      @change="picked"
    />
  </div>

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
    title="No files"
    description="Upload images, PDFs, audio or video, up to 25 MB each."
    @retry="library.items.reload"
  />

  <ul class="media-grid" :aria-busy="library.items.busy.value">
    <li v-for="item in list" :key="item.id">
      <button type="button" class="media-tile" @click="open(item)">
        <img v-if="isImage(item)" :src="item.url" :alt="item.alt" />
        <UIcon v-else name="i-lucide-file" class="size-8 text-muted" />
        <span class="truncate text-xs">{{ item.name }}</span>
      </button>
    </li>
  </ul>

  <MediaDetails
    v-if="selected"
    :item="selected"
    :library="library"
    @close="selected = undefined"
  />
</template>
