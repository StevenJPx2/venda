<script setup lang="ts">
import {
  useFieldInputs,
  useText,
  type EntryEdit,
  type FieldValue
} from '@venda/admin';
import { CollectionField } from '@venda/contract';
import { Predicate } from 'effect';

// When the entry stops being published: after this date, reads leave it out
// and the admin shows it as ended. Blank keeps it up.
const props = defineProps<{ edit: EntryEdit }>();
const { t } = useText();

const field = new CollectionField({
  key: 'unpublishAt',
  type: 'datetime',
  label: t('fields.unpublish.on'),
  help: null,
  required: false,
  options: null,
  min: null,
  max: null,
  to: null,
  many: false,
  items: null,
  fields: null,
  blocks: null
});

const input = useFieldInputs()(field.type);

const set = (value: FieldValue | null) =>
  props.edit.setUnpublishAt?.(
    Predicate.isString(value) && value ? value : null
  );
</script>

<template>
  <UFormField
    v-if="input && edit.setUnpublishAt"
    :help="t('fields.unpublish.help')"
  >
    <component
      :is="input"
      :field="field"
      :model-value="edit.unpublishAt ?? null"
      :readonly="edit.readonly"
      @update:model-value="set"
    />
  </UFormField>
</template>
