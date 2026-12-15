<script setup lang="ts">
// The feature image above the title: chosen from the media library or typed
// in as an address, shown, changed or removed here.
import { useText } from '@venda/admin';
import { MediaLibrary } from '@venda/editor-kit';
import type { MediaItem } from '@venda/contract';
import { shallowRef } from 'vue';
import { coverAddress } from './cover';

const props = defineProps<{ modelValue: string | null; readonly: boolean }>();

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();

const { t } = useText();
const asking = shallowRef(false);
const typed = shallowRef('');
const broken = shallowRef(false);
const choosing = shallowRef(false);

function ask(): void {
  typed.value = props.modelValue ?? '';
  asking.value = true;
}

function save(): void {
  asking.value = false;
  broken.value = false;
  emit('update:modelValue', coverAddress(typed.value));
}

function choose(item: MediaItem): void {
  choosing.value = false;
  asking.value = false;
  broken.value = false;
  emit('update:modelValue', item.url);
}

function remove(): void {
  broken.value = false;
  emit('update:modelValue', null);
}
</script>

<template>
  <div class="writer-cover">
    <form v-if="asking" class="cover-ask" @submit.prevent="save">
      <UInput
        v-model="typed"
        autofocus
        type="url"
        placeholder="https://"
        :aria-label="t('writer.cover.address')"
        class="flex-1"
        @keydown.escape="asking = false"
      />

      <UButton type="submit" :label="t('writer.cover.use')" />

      <UButton
        :label="t('writer.cover.media')"
        icon="i-lucide-images"
        color="neutral"
        variant="outline"
        @click="choosing = true"
      />

      <UButton
        :label="t('writer.cancel')"
        color="neutral"
        variant="ghost"
        @click="asking = false"
      />
    </form>

    <figure v-else-if="modelValue" class="cover-frame">
      <img
        v-if="!broken"
        :src="modelValue"
        :alt="t('writer.cover.alt')"
        class="cover-image"
        @error="broken = true"
      />

      <p v-else class="cover-broken text-sm text-muted">
        {{ t('writer.cover.broken', { url: modelValue }) }}
      </p>

      <div v-if="!readonly" class="cover-actions writer-chrome">
        <UButton
          icon="i-lucide-image"
          :label="t('writer.cover.change')"
          color="neutral"
          variant="soft"
          size="sm"
          @click="ask"
        />

        <UButton
          icon="i-lucide-trash-2"
          :label="t('writer.cover.remove')"
          color="neutral"
          variant="soft"
          size="sm"
          @click="remove"
        />
      </div>
    </figure>

    <UButton
      v-else-if="!readonly"
      icon="i-lucide-image-plus"
      :label="t('writer.cover.add')"
      color="neutral"
      variant="ghost"
      size="sm"
      class="writer-chrome cover-add"
      @click="ask"
    />

    <UModal
      v-model:open="choosing"
      :title="t('writer.cover.choose-title')"
      :description="t('writer.cover.choose-description')"
      :ui="{ content: 'max-w-3xl' }"
    >
      <template #body>
        <MediaLibrary choosing @choose="choose" />
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.writer-cover {
  margin-bottom: 1.5rem;
}
.cover-ask {
  display: flex;
  gap: 8px;
}
.cover-frame {
  position: relative;
  margin: 0;
}
.cover-image {
  display: block;
  width: 100%;
  max-height: 420px;
  object-fit: cover;
  border-radius: 8px;
}
.cover-broken {
  padding: 24px;
  border: 1px dashed var(--ui-border);
  border-radius: 8px;
  overflow-wrap: anywhere;
}
.cover-actions {
  position: absolute;
  top: 12px;
  right: 12px;
  display: flex;
  gap: 6px;
  opacity: 0;
}
.cover-frame:hover .cover-actions,
.cover-frame:focus-within .cover-actions {
  opacity: 1;
}
.cover-broken + .cover-actions {
  position: static;
  margin-top: 8px;
  opacity: 1;
}
.cover-add {
  margin-left: -10px;
}
</style>
