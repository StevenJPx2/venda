<script setup lang="ts">
import { useAdminRegistry, type CollectionSlot } from '@venda/admin';
import { computed } from 'vue';
import { KIND_ITEMS, picked, type ModelDraft } from './model';

// A collection's own settings: its name, words, kind, title field, and the
// view and editor it opens in. "Default" leaves the choice to its kind.
const draft = defineModel<ModelDraft>({ required: true });
const registry = useAdminRegistry();

// Selects cannot hold an empty value; this one stands for "leave it out".
const DEFAULT = '(default)';

const set = (change: Partial<ModelDraft>) => {
  draft.value = { ...draft.value, ...change };
};

const choices = (slots: ReadonlyArray<CollectionSlot>, chosen: string) => [
  { label: 'Default for its kind', value: DEFAULT },
  ...slots.flatMap(slot =>
    slot.kinds.includes(draft.value.kind) || slot.id === chosen
      ? [{ label: slot.label, value: slot.id }]
      : []
  )
];

const views = computed(() => choices(registry.views, draft.value.view));
const editors = computed(() => choices(registry.editors, draft.value.editor));
const titles = computed(() => [
  { label: 'Automatic (title)', value: DEFAULT },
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
  const kind = picked(KIND_ITEMS, value);

  if (kind) set({ kind });
}
</script>

<template>
  <UFormField label="Name">
    <UInput
      :model-value="draft.name"
      class="w-full"
      @update:model-value="value => set({ name: String(value) })"
    />
  </UFormField>

  <UFormField
    label="Description"
    help="Shown under the name. At most 300 characters."
  >
    <UTextarea
      :model-value="draft.description"
      maxlength="300"
      autoresize
      class="w-full"
      @update:model-value="value => set({ description: String(value) })"
    />
  </UFormField>

  <UFormField
    label="Page address"
    help="Where an entry lives on the site, with :slug for its slug, like /journal/:slug (or / for a single). Menus, the sitemap and canonical links use it."
  >
    <UInput
      :model-value="draft.path"
      placeholder="/journal/:slug"
      class="w-full font-mono"
      @update:model-value="value => set({ path: String(value) })"
    />
  </UFormField>

  <UFormField
    label="Preview address"
    help="Where the site shows an entry's saved edits, with {slug} and {token} in it, like https://example.com/blog/{slug}?preview={token}. Blank: no Preview button."
  >
    <UInput
      :model-value="draft.previewUrl"
      type="url"
      class="w-full"
      @update:model-value="value => set({ previewUrl: String(value) })"
    />
  </UFormField>

  <USwitch
    :model-value="draft.comments"
    label="Comments"
    description="Readers may comment on published entries; each waits in Comments for approval."
    @update:model-value="value => set({ comments: value === true })"
  />

  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="Kind">
      <USelect
        :model-value="draft.kind"
        :items="KIND_ITEMS"
        class="w-full"
        @update:model-value="value => chooseKind(String(value))"
      />
    </UFormField>

    <UFormField label="Title field">
      <USelect
        :model-value="draft.titleField || DEFAULT"
        :items="titles"
        class="w-full"
        @update:model-value="
          value => set({ titleField: chosen(titles, String(value)) })
        "
      />
    </UFormField>

    <UFormField label="View" help="How its entries are listed.">
      <USelect
        :model-value="draft.view || DEFAULT"
        :items="views"
        class="w-full"
        @update:model-value="
          value => set({ view: chosen(views, String(value)) })
        "
      />
    </UFormField>

    <UFormField label="Editor" help="Where an entry opens.">
      <USelect
        :model-value="draft.editor || DEFAULT"
        :items="editors"
        class="w-full"
        @update:model-value="
          value => set({ editor: chosen(editors, String(value)) })
        "
      />
    </UFormField>
  </div>
</template>
