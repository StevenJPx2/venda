<script setup lang="ts">
import type { IndexedEntry, MediaItem } from '@venda/contract';
import { computed, shallowRef } from 'vue';
import MediaFocus from './MediaFocus.vue';
import MediaUsage from './MediaUsage.vue';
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
const used = shallowRef<ReadonlyArray<IndexedEntry>>([]);
const picker = shallowRef<HTMLInputElement>();

const warning = computed(() =>
  used.value.length === 0
    ? 'No entry uses it.'
    : `${used.value.length === 1 ? 'One entry uses' : `${used.value.length} entries use`} it, and will show nothing there.`
);

async function replace() {
  const file = picker.value?.files?.[0];

  if (!file) return;

  await props.library.replace(props.item, file);

  if (!props.library.action.error.value) emit('close');
}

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
    :description="
      [
        item.type,
        item.width && item.height ? `${item.width} × ${item.height}` : '',
        sizeText(item.size)
      ]
        .filter(Boolean)
        .join(', ')
    "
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

        <MediaUsage v-model="used" :item="item" />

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
            label="Replace file"
            icon="i-lucide-replace"
            color="neutral"
            variant="outline"
            @click="picker?.click()"
          />

          <input
            ref="picker"
            type="file"
            :accept="`${item.type.split('/')[0]}/*,application/pdf`"
            class="hidden"
            @change="replace"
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
    :description="warning"
    label="Delete"
    :busy="library.action.busy.value"
    @confirm="remove"
  />
</template>
