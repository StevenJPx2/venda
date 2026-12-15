<script setup lang="ts">
import {
  useFieldInputs,
  useText,
  type EntryEdit,
  type FieldValue
} from '@venda/admin';
import type { CollectionField, CollectionSummary } from '@venda/contract';
import { FieldList, PanelList } from '@venda/editor-kit';
import { computed } from 'vue';
import { coverFieldOf } from './cover';
import { textOf } from './text';

// Everything about an entry that is not its words: the file, when it
// publishes, and the rest of its fields, each in its installed input.
const props = defineProps<{
  collection: CollectionSummary;
  edit: EntryEdit;
}>();

const inputFor = useFieldInputs();
const { t } = useText();

const publishDate = {
  key: 'publishedAt',
  type: 'datetime',
  label: t('writer.details.publish-date'),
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
} satisfies CollectionField;

const dateInput = inputFor(publishDate.type);
const file = computed(
  () => `content/${props.collection.slug}/${props.edit.slug}`
);

// The feature image, title and body are on the canvas.
const onCanvas = computed(
  () =>
    new Set([
      coverFieldOf(props.collection),
      props.collection.titleField,
      props.collection.bodyField
    ])
);

const panelFields = computed(() =>
  props.collection.fields.filter(field => !onCanvas.value.has(field.key))
);

const setPublishedAt = (value: FieldValue | null) =>
  props.edit.setPublishedAt(textOf(value));
</script>

<template>
  <div class="writer-details">
    <p class="text-xs text-muted break-all">{{ file }}</p>

    <UFormField :label="publishDate.label">
      <component
        :is="dateInput"
        v-if="dateInput"
        :field="publishDate"
        :model-value="edit.publishedAt"
        :readonly="edit.readonly"
        @update:model-value="setPublishedAt"
      />

      <p v-else class="text-sm text-muted">
        {{ t('writer.details.no-input') }}
      </p>
    </UFormField>

    <FieldList :fields="panelFields" :edit="edit" />

    <PanelList :collection="collection" :edit="edit" />
  </div>
</template>

<style scoped>
.writer-details {
  display: grid;
  gap: 20px;
}
</style>
