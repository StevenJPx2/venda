<script setup lang="ts">
import {
  fieldLabel,
  useFieldInputs,
  type EntryEdit,
  type FieldValue,
  useText
} from '@venda/admin';
import type { CollectionField } from '@venda/contract';
import { computed } from 'vue';

// Fields of an entry, each in the input installed for its type, labelled and
// explained as the model declares. Shared by the form and the writer's panel.
const props = defineProps<{
  fields: ReadonlyArray<CollectionField>;
  edit: EntryEdit;
}>();
const inputFor = useFieldInputs();
const { t } = useText();

const rows = computed(() =>
  props.fields.map(field => ({
    field,
    label: fieldLabel(field),
    input: inputFor(field.type)
  }))
);

const set = (key: string, value: FieldValue | null) =>
  props.edit.set(key, value);
</script>

<template>
  <UFormField
    v-for="row in rows"
    :key="row.field.key"
    :label="row.label"
    :help="row.field.help ?? ''"
    :required="row.field.required"
    :data-field="row.field.key"
  >
    <component
      :is="row.input"
      v-if="row.input"
      :field="row.field"
      :model-value="edit.data[row.field.key] ?? null"
      :readonly="edit.readonly"
      @update:model-value="
        (value: FieldValue | null) => set(row.field.key, value)
      "
    />

    <p v-else class="text-sm text-muted">
      {{ t('kit.fields.no-input', { type: row.field.type }) }}
    </p>
  </UFormField>
</template>
