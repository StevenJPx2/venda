<script setup lang="ts">
import { useFieldInputs, useText, type FieldValue } from '@venda/admin';
import { CollectionField } from '@venda/contract';
import { Predicate } from 'effect';
import { computed } from 'vue';
import { groupOf, type FieldProps } from './values';

// How search engines and shared links show the entry: a title, a
// description, an image, the canonical address, and whether to hide it from
// search. A preview shows the result as a search engine might.
const props = defineProps<FieldProps>();
const emit = defineEmits<{
  'update:modelValue': [value: Record<string, FieldValue> | null];
}>();
const imageInput = useFieldInputs()('image');
const { t } = useText();

// Lengths search results show before cutting.
const TITLE_SHOWN = 60;
const DESCRIPTION_SHOWN = 160;

const values = computed(() => groupOf(props.modelValue));

const textAt = (key: string) => {
  const value = values.value[key];

  return Predicate.isString(value) ? value : '';
};

const shown = (key: string, max: number) =>
  t('fields.seo.shown', {
    count: String(textAt(key).length),
    max: String(max)
  });

function set(key: string, value: FieldValue | null) {
  const next = Object.fromEntries(
    Object.entries({ ...values.value, [key]: value }).filter(
      (entry): entry is [string, FieldValue] =>
        entry[1] !== null && entry[1] !== '' && entry[1] !== false
    )
  );

  emit('update:modelValue', Object.keys(next).length ? next : null);
}

const imageField = new CollectionField({
  key: 'image',
  type: 'image',
  label: t('fields.seo.image'),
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

const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;
</script>

<template>
  <div class="grid gap-3 rounded-md border border-default p-3">
    <div
      class="rounded-md bg-elevated p-3"
      :aria-label="t('fields.seo.preview')"
    >
      <p class="truncate text-base text-primary">
        {{ cut(textAt('title'), TITLE_SHOWN) || t('fields.seo.title-sample') }}
      </p>

      <p class="text-sm text-muted">
        {{
          cut(textAt('description'), DESCRIPTION_SHOWN) ||
          t('fields.seo.description-sample')
        }}
      </p>
    </div>

    <UFormField
      :label="t('fields.seo.title')"
      :help="shown('title', TITLE_SHOWN)"
    >
      <UInput
        :model-value="textAt('title')"
        :disabled="readonly"
        maxlength="200"
        class="w-full"
        @update:model-value="(value: string) => set('title', String(value))"
      />
    </UFormField>

    <UFormField
      :label="t('fields.seo.description')"
      :help="shown('description', DESCRIPTION_SHOWN)"
    >
      <UTextarea
        :model-value="textAt('description')"
        :disabled="readonly"
        maxlength="500"
        autoresize
        class="w-full"
        @update:model-value="
          (value: string) => set('description', String(value))
        "
      />
    </UFormField>

    <UFormField
      :label="t('fields.seo.image')"
      :help="t('fields.seo.image-help')"
    >
      <component
        :is="imageInput"
        v-if="imageInput"
        :field="imageField"
        :model-value="values.image ?? null"
        :readonly="readonly"
        @update:model-value="(value: FieldValue | null) => set('image', value)"
      />
    </UFormField>

    <UFormField
      :label="t('fields.seo.canonical')"
      :help="t('fields.seo.canonical-help')"
    >
      <UInput
        :model-value="textAt('canonical')"
        :disabled="readonly"
        type="url"
        class="w-full"
        @update:model-value="(value: string) => set('canonical', String(value))"
      />
    </UFormField>

    <USwitch
      :model-value="values.noindex === true"
      :disabled="readonly"
      :label="t('fields.seo.noindex')"
      :description="t('fields.seo.noindex-help')"
      @update:model-value="(value: boolean) => set('noindex', value === true)"
    />
  </div>
</template>
