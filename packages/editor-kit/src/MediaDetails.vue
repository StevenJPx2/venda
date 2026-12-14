<script setup lang="ts">
import type { MediaItem } from '@venda/contract';
import { shallowRef } from 'vue';
import MediaFocus from './MediaFocus.vue';
import { isImage, sizeText, type MediaLibraryState } from './media';

// One file: its preview and focal point, alt text, caption, folder, address
// and delete.
const props = defineProps<{
  item: MediaItem;
  library: MediaLibraryState;
}>();
const emit = defineEmits<{ close: [] }>();
const alt = shallowRef(props.item.alt);
const caption = shallowRef(props.item.caption);
const folder = shallowRef(props.item.folder);
const focus = shallowRef(props.item.focus);
const confirming = shallowRef(false);

const copy = () => navigator.clipboard.writeText(props.item.url);

async function save() {
  await props.library.save(props.item, {
    alt: alt.value,
    caption: caption.value,
    folder: folder.value,
    focus: focus.value
  });

  if (!props.library.action.error.value) emit('close');
}

async function remove() {
  await props.library.remove(props.item);
  confirming.value = false;

  if (!props.library.action.error.value) emit('close');
}
</script>

<template>
  <USlideover
    :open="true"
    :title="item.name"
    :description="`${item.type}, ${sizeText(item.size)}`"
    @update:open="emit('close')"
  >
    <template #body>
      <form class="grid gap-4" @submit.prevent="save">
        <MediaFocus v-if="isImage(item)" v-model="focus" :item="item" />

        <UFormField
          label="Alt text"
          help="What the image shows, for people who cannot see it."
        >
          <UTextarea v-model="alt" :rows="2" class="w-full" />
        </UFormField>

        <UFormField
          label="Caption"
          help="Shown under the file where a site wants it."
        >
          <UTextarea v-model="caption" :rows="2" class="w-full" />
        </UFormField>

        <UFormField
          label="Folder"
          help="Like blog or team/2026; blank for none."
        >
          <UInput v-model="folder" class="w-full font-mono" />
        </UFormField>

        <UFormField label="Address">
          <UInput :model-value="item.url" readonly class="w-full" />
        </UFormField>

        <p
          v-if="library.action.error.value"
          role="alert"
          class="text-sm text-error"
        >
          {{ library.action.error.value }}
        </p>

        <div class="flex flex-wrap gap-2">
          <UButton
            type="submit"
            label="Save"
            :loading="library.action.busy.value"
          />

          <UButton
            label="Copy address"
            icon="i-lucide-clipboard"
            color="neutral"
            variant="outline"
            @click="copy"
          />

          <UButton
            label="Delete"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            @click="confirming = true"
          />
        </div>
      </form>
    </template>
  </USlideover>

  <AdminConfirm
    v-model:open="confirming"
    title="Delete this file?"
    description="Entries that use its address will show nothing there."
    label="Delete"
    :busy="library.action.busy.value"
    @confirm="remove"
  />
</template>
