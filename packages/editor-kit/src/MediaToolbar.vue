<script setup lang="ts">
import { useText } from '@venda/admin';
import { computed, shallowRef } from 'vue';
import MediaSources from './MediaSources.vue';
import {
  ALL_FOLDERS,
  folderQueryOf,
  kindItems,
  NO_FOLDER,
  type MediaLibraryState
} from './media';

// Search, the folder and kind filters, Select (on the library's own screen)
// and Upload, into the folder being looked at.
const props = defineProps<{
  library: MediaLibraryState;
  choosing: boolean;
  selecting: boolean;
}>();
const emit = defineEmits<{ select: [on: boolean] }>();
const picker = shallowRef<HTMLInputElement>();
const { t } = useText();
const kinds = computed(() => kindItems(t));

const folderItems = computed(() => [
  { label: t('kit.toolbar.all-folders'), value: ALL_FOLDERS },
  { label: t('kit.toolbar.no-folder'), value: NO_FOLDER },
  ...(props.library.folders.data.value ?? []).map(folder => ({
    label: `${folder.name} (${folder.count})`,
    value: folder.name
  }))
]);

function picked(event: Event) {
  const input = event.target;

  if (!(input instanceof HTMLInputElement) || !input.files) return;

  void props.library.upload([...input.files]);
  input.value = '';
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UInput
      :model-value="library.search.value"
      icon="i-lucide-search"
      :placeholder="t('kit.toolbar.search')"
      :aria-label="t('kit.toolbar.search-label')"
      class="min-w-56 flex-1"
      @update:model-value="(value: string) => library.bySearch(String(value))"
    />

    <USelect
      :model-value="library.folder.value"
      :items="folderItems"
      :aria-label="t('kit.folder')"
      class="w-44"
      @update:model-value="library.byFolder"
    />

    <USelect
      :model-value="library.kind.value"
      :items="kinds"
      :aria-label="t('kit.toolbar.kind')"
      class="w-36"
      @update:model-value="library.byKind"
    />

    <UButton
      v-if="!choosing"
      :label="selecting ? t('kit.toolbar.done') : t('kit.toolbar.select')"
      icon="i-lucide-check-square"
      color="neutral"
      variant="outline"
      @click="emit('select', !selecting)"
    />

    <MediaSources
      :folder="folderQueryOf(library.folder.value) ?? ''"
      @added="library.reload"
    />

    <UButton
      :label="t('kit.toolbar.upload')"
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
</template>
