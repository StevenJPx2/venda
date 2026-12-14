<script setup lang="ts">
import type { MediaItem } from '@venda/contract';
import { isImage, previewOf } from './media';

// One file in the grid: its picture or a file icon, its name, and while
// selecting, whether it is selected.
defineProps<{ item: MediaItem; selecting: boolean; marked: boolean }>();

defineEmits<{ open: [] }>();
</script>

<template>
  <button
    type="button"
    class="media-tile relative"
    :aria-pressed="selecting ? marked : undefined"
    :class="{ 'ring-2 ring-primary': marked }"
    @click="$emit('open')"
  >
    <UIcon
      v-if="selecting"
      :name="marked ? 'i-lucide-check-square' : 'i-lucide-square'"
      class="absolute top-2 left-2 size-5 rounded bg-default text-primary"
    />

    <img v-if="isImage(item)" :src="previewOf(item, 384)" :alt="item.alt" />
    <UIcon v-else name="i-lucide-file" class="size-8 text-muted" />
    <span class="truncate text-xs">{{ item.name }}</span>
  </button>
</template>
