<script setup lang="ts">
import { useText } from '@venda/admin';
import { tagsOf, type FieldProps } from './values';

// Any of the choices the model lists; none unsets the field.
defineProps<FieldProps>();

const { t } = useText();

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
    :placeholder="t('fields.multiselect.placeholder')"
    class="w-full"
    @update:model-value="choose"
  />
</template>
