<script setup lang="ts">
import { tagsOf, type FieldProps } from './values';

// Any of the choices the model lists; none unsets the field.
defineProps<FieldProps>();

const emit = defineEmits<{ 'update:modelValue': [value: string[] | null] }>();

const choose = (value: ReadonlyArray<string>) =>
  emit('update:modelValue', value.length ? [...value] : null);
</script>

<template>
  <USelectMenu
    :model-value="tagsOf(modelValue)"
    :items="[...(field.options ?? [])]"
    multiple
    :disabled="readonly"
    placeholder="Choose any"
    class="w-full"
    @update:model-value="choose"
  />
</template>
