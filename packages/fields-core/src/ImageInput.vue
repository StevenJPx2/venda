<script setup lang="ts">
import { useText } from '@venda/admin';
import type { MediaItem } from '@venda/contract';
import { MediaLibrary } from '@venda/editor-kit';
import { computed, shallowRef } from 'vue';
import { textOf, textValue, type FieldProps } from './values';

// An image's or a file's address: typed, or chosen from the media library
// (where it can be uploaded first). An image shows itself, a file its name.
const props = defineProps<FieldProps>();
const { t } = useText();
const image = computed(() => props.field.type === 'image');
const name = computed(() =>
  decodeURIComponent(textOf(props.modelValue).split('/').pop() ?? '')
);

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();
const choosing = shallowRef(false);

function choose(item: MediaItem) {
  emit('update:modelValue', item.url);
  choosing.value = false;
}
</script>

<template>
  <div class="grid gap-2">
    <img
      v-if="image && textOf(modelValue)"
      :src="textOf(modelValue)"
      alt=""
      class="max-h-40 w-fit rounded-md object-contain"
    />

    <ULink
      v-else-if="textOf(modelValue)"
      :to="textOf(modelValue)"
      target="_blank"
      class="inline-flex w-fit items-center gap-1.5 text-sm"
    >
      <UIcon name="i-lucide-file" class="size-4" />
      {{ name }}
    </ULink>

    <div class="flex gap-2">
      <UInput
        :model-value="textOf(modelValue)"
        type="url"
        :readonly="readonly"
        class="flex-1"
        @update:model-value="
          (value: string) => emit('update:modelValue', textValue(String(value)))
        "
      />

      <UButton
        v-if="!readonly"
        :label="t('fields.image.choose')"
        :icon="image ? 'i-lucide-image' : 'i-lucide-file'"
        color="neutral"
        variant="outline"
        @click="choosing = true"
      />
    </div>
  </div>

  <UModal
    v-model:open="choosing"
    :title="t(image ? 'fields.image.choose-image' : 'fields.image.choose-file')"
    :description="t('fields.image.choose-help')"
    :ui="{ content: 'max-w-3xl' }"
  >
    <template #body>
      <MediaLibrary choosing @choose="choose" />
    </template>
  </UModal>
</template>
