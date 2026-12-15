<script setup lang="ts">
import { computed } from 'vue';
import { slugWhileTyping } from '@venda/contract';
import { textOf, textValue, type FieldProps } from './values';

// One line of text: plain text, an address, an email, a date, or a slug
// (kept lowercase with hyphens as it is typed).
const props = defineProps<FieldProps>();
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();

// Field types with an input type of their own; the rest are plain text.
const KIND = new Map<string, 'url' | 'date' | 'email'>([
  ['url', 'url'],
  ['date', 'date'],
  ['email', 'email']
]);

const inputType = computed(() => KIND.get(props.field.type) ?? 'text');

const typed = (text: string) =>
  textValue(props.field.type === 'slug' ? slugWhileTyping(text) : text);
</script>

<template>
  <UInput
    :model-value="textOf(modelValue)"
    :type="inputType"
    :maxlength="field.max ?? undefined"
    :readonly="readonly"
    class="w-full"
    @update:model-value="
      (value: string) => emit('update:modelValue', typed(String(value)))
    "
  />
</template>
