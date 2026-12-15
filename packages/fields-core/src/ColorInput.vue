<script setup lang="ts">
import { useText } from '@venda/admin';
import { textOf, textValue, type FieldProps } from './values';

// A hex color: typed, or picked.
defineProps<FieldProps>();

const { t } = useText();

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();
</script>

<template>
  <div class="flex gap-2">
    <UPopover :disabled="readonly">
      <UButton
        color="neutral"
        variant="outline"
        :aria-label="t('fields.color.pick')"
        :disabled="readonly"
      >
        <span
          class="size-5 rounded ring-1 ring-default"
          :style="{ background: textOf(modelValue) || 'transparent' }"
        />
      </UButton>

      <template #content>
        <UColorPicker
          :model-value="textOf(modelValue) || '#000000'"
          class="p-2"
          @update:model-value="
            (value: string | undefined) =>
              emit('update:modelValue', textValue(String(value ?? '')))
          "
        />
      </template>
    </UPopover>

    <UInput
      :model-value="textOf(modelValue)"
      placeholder="#6366f1"
      :readonly="readonly"
      class="flex-1 font-mono"
      @update:model-value="
        (value: string) => emit('update:modelValue', textValue(String(value)))
      "
    />
  </div>
</template>
