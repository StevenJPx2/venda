<script setup lang="ts">
import { useText, type FieldValue } from '@venda/admin';
import { shallowRef, watch } from 'vue';
import { menuRow, menuValue, rowsOf, type MenuRow } from './menu';
import MenuRows from './MenuRows.vue';
import type { FieldProps } from './values';

// A menu: items with a label and a link to a page or an address, up to three
// levels deep. Items still missing a label or a link stay on screen but are
// left out of the value; an empty menu unsets the field.
const props = defineProps<FieldProps>();
const emit = defineEmits<{
  'update:modelValue': [value: FieldValue[] | null];
}>();

const { t } = useText();

const rows = shallowRef(rowsOf(props.modelValue));

// A value from outside (another save, a restore) replaces the rows.
watch(
  () => props.modelValue,
  value => {
    if (JSON.stringify(value ?? []) !== JSON.stringify(menuValue(rows.value)))
      rows.value = rowsOf(value);
  }
);

function send(next: ReadonlyArray<MenuRow>) {
  rows.value = next;

  const value = menuValue(next);

  emit('update:modelValue', value.length ? value : null);
}
</script>

<template>
  <div class="grid gap-2">
    <MenuRows
      :rows="rows"
      :depth="1"
      :readonly="readonly"
      @update:rows="send"
    />

    <UButton
      v-if="!readonly"
      :label="t('fields.menu.add')"
      icon="i-lucide-plus"
      size="sm"
      color="neutral"
      variant="outline"
      class="w-fit"
      @click="send([...rows, menuRow()])"
    />
  </div>
</template>
