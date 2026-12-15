<script setup lang="ts">
import {
  fieldLabel,
  useFieldInputs,
  useText,
  type FieldValue
} from '@venda/admin';
import { computed } from 'vue';
import { groupOf, type FieldProps } from './values';

// A group: each of its fields in the input installed for its type. A group
// with nothing filled in unsets the field.
const props = defineProps<FieldProps>();
const emit = defineEmits<{
  'update:modelValue': [value: Record<string, FieldValue> | null];
}>();
const inputFor = useFieldInputs();
const { t } = useText();

const rows = computed(() =>
  (props.field.fields ?? []).map(field => ({
    field,
    label: fieldLabel(field),
    input: inputFor(field.type)
  }))
);

function set(key: string, value: FieldValue | null) {
  const next = Object.fromEntries(
    Object.entries({ ...groupOf(props.modelValue), [key]: value }).filter(
      (entry): entry is [string, FieldValue] => entry[1] !== null
    )
  );

  emit('update:modelValue', Object.keys(next).length ? next : null);
}
</script>

<template>
  <div class="grid gap-3 rounded-md border border-default p-3">
    <UFormField
      v-for="row in rows"
      :key="row.field.key"
      :label="row.label"
      :help="row.field.help ?? ''"
      :required="row.field.required"
    >
      <component
        :is="row.input"
        v-if="row.input"
        :field="row.field"
        :model-value="groupOf(modelValue)[row.field.key] ?? null"
        :readonly="readonly"
        @update:model-value="
          (value: FieldValue | null) => set(row.field.key, value)
        "
      />

      <p v-else class="text-sm text-muted">
        {{ t('fields.group.no-input', { type: row.field.type }) }}
      </p>
    </UFormField>
  </div>
</template>
