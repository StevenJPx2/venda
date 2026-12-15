<script setup lang="ts">
import { useText } from '@venda/admin';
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
const text = useText();
const { t, tn } = text;
const alt = shallowRef(props.item.alt);
const caption = shallowRef(props.item.caption);
const folder = shallowRef(props.item.folder);
const focus = shallowRef(props.item.focus);
const confirming = shallowRef(false);
const used = shallowRef<ReadonlyArray<IndexedEntry>>([]);
const picker = shallowRef<HTMLInputElement>();

const warning = computed(() =>
  used.value.length === 0
    ? t('kit.details.unused')
    : tn('kit.details.used', used.value.length)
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
        sizeText(item.size, text)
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
          :label="t('kit.details.alt')"
          :help="t('kit.details.alt-help')"
        >
          <UTextarea v-model="alt" :rows="2" class="w-full" />
        </UFormField>

        <UFormField
          :label="t('kit.details.caption')"
          :help="t('kit.details.caption-help')"
        >
          <UTextarea v-model="caption" :rows="2" class="w-full" />
        </UFormField>

        <UFormField
          :label="t('kit.folder')"
          :help="t('kit.details.folder-help')"
        >
          <UInput v-model="folder" class="w-full font-mono" />
        </UFormField>

        <UFormField :label="t('kit.details.address')">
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
            :label="t('kit.details.save')"
            :loading="library.action.busy.value"
          />

          <UButton
            :label="t('kit.details.copy')"
            icon="i-lucide-clipboard"
            color="neutral"
            variant="outline"
            @click="copy"
          />

          <UButton
            :label="t('kit.details.replace')"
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
            :label="t('kit.delete')"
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
    :title="t('kit.details.delete-title')"
    :description="warning"
    :label="t('kit.delete')"
    :busy="library.action.busy.value"
    @confirm="remove"
  />
</template>
