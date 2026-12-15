<script setup lang="ts">
import { fieldLabel, useText, type FieldValue } from '@venda/admin';
import { CollectionField } from '@venda/contract';
import { Predicate } from 'effect';
import { computed, shallowRef, watch } from 'vue';
import GroupInput from './GroupInput.vue';
import RowButtons from './RowButtons.vue';
import { groupOf, itemsOf, moved, type FieldProps } from './values';

// Blocks: each of a type the field takes, with that type's fields, added from
// a menu and moved or removed. Each block is kept as { type, ...values }.
const props = defineProps<FieldProps>();
const { t, or } = useText();
const emit = defineEmits<{
  'update:modelValue': [value: FieldValue[] | null];
}>();

interface Row {
  readonly id: number;
  readonly value: Readonly<Record<string, FieldValue>>;
}

let nextId = 0;

const rowOf = (value: Readonly<Record<string, FieldValue>>): Row => {
  nextId += 1;

  return { id: nextId, value };
};

const rowsOf = (value: FieldValue | null) =>
  itemsOf(value).map(item => rowOf(groupOf(item)));

const rows = shallowRef<ReadonlyArray<Row>>(rowsOf(props.modelValue));

const valueOf = (next: ReadonlyArray<Row>) => next.map(row => row.value);

// A value from outside (another save, a restore) replaces the rows.
watch(
  () => props.modelValue,
  value => {
    if (JSON.stringify(itemsOf(value)) !== JSON.stringify(valueOf(rows.value)))
      rows.value = rowsOf(value);
  }
);

function send(next: ReadonlyArray<Row>) {
  rows.value = next;
  emit('update:modelValue', next.length ? valueOf(next) : null);
}

// A block type's and its fields' words in the admin's language, when the
// plugin that shows them has translations for the model's English words.
const inAdminLanguage = (
  type: string,
  field: CollectionField
): CollectionField =>
  new CollectionField({
    key: field.key,
    type: field.type,
    label: or(
      'blocks.' + type + '.fields.' + field.key + '.label',
      fieldLabel(field)
    ),
    help: field.help
      ? or('blocks.' + type + '.fields.' + field.key + '.help', field.help)
      : null,
    required: field.required,
    options: field.options,
    min: field.min,
    max: field.max,
    to: field.to,
    many: field.many,
    items: field.items,
    fields: field.fields,
    blocks: field.blocks
  });

const kinds = computed(() =>
  (props.field.blocks ?? []).map(kind => ({
    type: kind.type,
    label: or('blocks.' + kind.type + '.label', kind.label),
    fields: kind.fields.map(field => inAdminLanguage(kind.type, field))
  }))
);

const typeOf = (row: Row) =>
  Predicate.isString(row.value.type) ? row.value.type : '';

const kindOf = (row: Row) =>
  kinds.value.find(kind => kind.type === typeOf(row));

/** The block's fields as a group, so a group's input edits them. */
const groupFor = (row: Row) =>
  new CollectionField({
    key: '',
    type: 'group',
    label: null,
    help: null,
    required: false,
    options: null,
    min: null,
    max: null,
    to: null,
    many: false,
    items: null,
    fields: kindOf(row)?.fields ?? [],
    blocks: null
  });

const valuesOf = (row: Row) =>
  Object.fromEntries(
    Object.entries(row.value).filter(([key]) => key !== 'type')
  );

const setAt = (id: number, values: FieldValue | null) =>
  send(
    rows.value.map(row =>
      row.id === id
        ? { id, value: { ...groupOf(values), type: typeOf(row) } }
        : row
    )
  );

const remove = (id: number) => send(rows.value.filter(row => row.id !== id));

const adding = computed(() =>
  kinds.value.map(kind => ({
    label: kind.label,
    onSelect: () => send([...rows.value, rowOf({ type: kind.type })])
  }))
);
</script>

<template>
  <div class="grid gap-3">
    <div v-for="(row, index) in rows" :key="row.id" class="grid gap-1">
      <div class="flex items-center gap-1">
        <p class="flex-1 text-sm font-medium text-highlighted">
          {{ kindOf(row)?.label ?? typeOf(row) }}
        </p>

        <RowButtons
          v-if="!readonly"
          :index="index"
          :count="rows.length"
          :name="t('fields.blocks.name', { number: String(index + 1) })"
          @move="to => send(moved(rows, index, to))"
          @remove="remove(row.id)"
        />
      </div>

      <GroupInput
        v-if="kindOf(row)"
        :field="groupFor(row)"
        :model-value="valuesOf(row)"
        :readonly="readonly"
        @update:model-value="values => setAt(row.id, values)"
      />

      <p v-else class="text-sm text-muted">
        {{ t('fields.blocks.gone', { type: typeOf(row) }) }}
      </p>
    </div>

    <UDropdownMenu v-if="!readonly" :items="adding">
      <UButton
        :label="t('fields.blocks.add')"
        icon="i-lucide-plus"
        size="sm"
        color="neutral"
        variant="outline"
        class="w-fit"
      />
    </UDropdownMenu>
  </div>
</template>
