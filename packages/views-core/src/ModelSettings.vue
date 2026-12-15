<script setup lang="ts">
import { useAdminRegistry, useText, type CollectionSlot } from '@venda/admin';
import { computed } from 'vue';
import { kindItems, picked, type ModelDraft } from './model';

// A collection's own settings: its name, words, kind, title field, and the
// view and editor it opens in. "Default" leaves the choice to its kind.
const draft = defineModel<ModelDraft>({ required: true });
const registry = useAdminRegistry();
const { t, or } = useText();
const kinds = computed(() => kindItems(t));

// Selects cannot hold an empty value; this one stands for "leave it out".
const DEFAULT = '(default)';

const set = (change: Partial<ModelDraft>) => {
  draft.value = { ...draft.value, ...change };
};

const choices = (
  slots: ReadonlyArray<CollectionSlot>,
  chosen: string,
  group: 'views' | 'editors'
) => [
  { label: t('settings.collection.default-slot'), value: DEFAULT },
  ...slots.flatMap(slot =>
    slot.kinds.includes(draft.value.kind) || slot.id === chosen
      ? [{ label: or(`${group}.${slot.id}.label`, slot.label), value: slot.id }]
      : []
  )
];

const views = computed(() =>
  choices(registry.views, draft.value.view, 'views')
);
const editors = computed(() =>
  choices(registry.editors, draft.value.editor, 'editors')
);
const titles = computed(() => [
  { label: t('settings.collection.title-auto'), value: DEFAULT },
  ...draft.value.fields.flatMap(field =>
    field.type === 'text' && field.key.trim()
      ? [{ label: field.key, value: field.key }]
      : []
  )
]);

const chosen = (
  items: ReadonlyArray<{ value: string }>,
  value: string
): string => {
  const item = picked(items, value);

  return item === undefined || item === DEFAULT ? '' : item;
};

function chooseKind(value: string) {
  const kind = picked(kinds.value, value);

  if (kind) set({ kind });
}
</script>

<template>
  <UFormField :label="t('settings.collection.name')">
    <UInput
      :model-value="draft.name"
      class="w-full"
      @update:model-value="(value: string) => set({ name: String(value) })"
    />
  </UFormField>

  <UFormField
    :label="t('settings.collection.description')"
    :help="t('settings.collection.description-help')"
  >
    <UTextarea
      :model-value="draft.description"
      maxlength="300"
      autoresize
      class="w-full"
      @update:model-value="
        (value: string) => set({ description: String(value) })
      "
    />
  </UFormField>

  <UFormField
    :label="t('settings.collection.path')"
    :help="t('settings.collection.path-help')"
  >
    <UInput
      :model-value="draft.path"
      placeholder="/journal/:slug"
      class="w-full font-mono"
      @update:model-value="(value: string) => set({ path: String(value) })"
    />
  </UFormField>

  <UFormField
    :label="t('settings.collection.preview')"
    :help="
      t('settings.collection.preview-help', {
        slug: '{slug}',
        token: '{token}'
      })
    "
  >
    <UInput
      :model-value="draft.previewUrl"
      type="url"
      class="w-full"
      @update:model-value="
        (value: string) => set({ previewUrl: String(value) })
      "
    />
  </UFormField>

  <USwitch
    :model-value="draft.comments"
    :label="t('settings.collection.comments')"
    :description="t('settings.collection.comments-help')"
    @update:model-value="(value: boolean) => set({ comments: value === true })"
  />

  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField :label="t('settings.collection.kind')">
      <USelect
        :model-value="draft.kind"
        :items="kinds"
        class="w-full"
        @update:model-value="(value: string) => chooseKind(String(value))"
      />
    </UFormField>

    <UFormField :label="t('settings.collection.title-field')">
      <USelect
        :model-value="draft.titleField || DEFAULT"
        :items="titles"
        class="w-full"
        @update:model-value="
          (value: string) => set({ titleField: chosen(titles, String(value)) })
        "
      />
    </UFormField>

    <UFormField
      :label="t('settings.collection.view')"
      :help="t('settings.collection.view-help')"
    >
      <USelect
        :model-value="draft.view || DEFAULT"
        :items="views"
        class="w-full"
        @update:model-value="
          (value: string) => set({ view: chosen(views, String(value)) })
        "
      />
    </UFormField>

    <UFormField
      :label="t('settings.collection.editor')"
      :help="t('settings.collection.editor-help')"
    >
      <USelect
        :model-value="draft.editor || DEFAULT"
        :items="editors"
        class="w-full"
        @update:model-value="
          (value: string) => set({ editor: chosen(editors, String(value)) })
        "
      />
    </UFormField>
  </div>
</template>
