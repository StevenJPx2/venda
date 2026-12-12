<script setup lang="ts">
import type { MediaItem } from '@venda/contract';
import { shallowRef } from 'vue';
import { isImage, sizeText, type useMediaLibrary } from './media';

// One file: its preview, alt text, address and delete.
const props = defineProps<{
  item: MediaItem;
  library: ReturnType<typeof useMediaLibrary>;
}>();
const emit = defineEmits<{ close: [] }>();
const alt = shallowRef(props.item.alt);
const confirming = shallowRef(false);

const copy = () => navigator.clipboard.writeText(props.item.url);

async function save() {
  await props.library.saveAlt(props.item, alt.value);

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
      <div class="grid gap-4">
        <img
          v-if="isImage(item)"
          :src="item.url"
          :alt="item.alt"
          class="max-h-72 w-full rounded-md object-contain"
        />

        <UFormField
          label="Alt text"
          help="What the image shows, for people who cannot see it."
        >
          <UTextarea v-model="alt" :rows="2" class="w-full" />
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
            label="Save"
            :loading="library.action.busy.value"
            @click="save"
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
      </div>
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
