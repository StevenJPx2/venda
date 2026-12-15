<script setup lang="ts">
import { useText } from '@venda/admin';
import { textOf, type FieldProps } from './values';

// One of the choices the model lists.
defineProps<FieldProps>();

const { t } = useText();

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();
</script>

<template>
  <USelect
    :model-value="textOf(modelValue)"
    :items="[...(field.options ?? [])]"
    :disabled="readonly"
    :placeholder="t('fields.select.placeholder')"
    class="w-full"
    @update:model-value="
      (value: string | null) =>
        emit('update:modelValue', value ? String(value) : null)
    "
  />
</template>
