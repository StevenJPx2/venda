<script setup lang="ts">
import { useText } from '@venda/admin';
import { computed } from 'vue';
import type { ScreenDraft, ScreenMode } from './general';

// One screen's description: its plugin's words, the site's own, or none.
const draft = defineModel<ScreenDraft>({ required: true });
const { t, or } = useText();

const MODES = computed(
  () =>
    [
      { label: t('settings.screens.default'), value: 'default' },
      { label: t('settings.screens.own'), value: 'own' },
      { label: t('settings.screens.hidden'), value: 'hidden' }
    ] satisfies ReadonlyArray<{ label: string; value: ScreenMode }>
);

// The screen's words in the admin's language; an id no screen has stays as it is.
const title = computed(() =>
  or(`pages.${draft.value.id}.title`, draft.value.title)
);
const fallback = computed(() =>
  draft.value.fallback
    ? or(`pages.${draft.value.id}.description`, draft.value.fallback)
    : ''
);

// The select hands back one of the values it was given; anything else changes nothing.
function choose(value: string) {
  const picked = MODES.value.find(mode => mode.value === value);

  if (picked) draft.value = { ...draft.value, mode: picked.value };
}
</script>

<template>
  <UFormField
    :label="title"
    :description="
      draft.stray ? t('settings.screens.stray', { id: draft.id }) : draft.id
    "
  >
    <div class="grid gap-2">
      <USelect
        :model-value="draft.mode"
        :items="MODES"
        :aria-label="t('settings.screens.select', { title })"
        class="w-40"
        @update:model-value="(value: string) => choose(String(value))"
      />

      <UTextarea
        v-if="draft.mode === 'own'"
        :model-value="draft.text"
        :placeholder="fallback"
        maxlength="300"
        autoresize
        class="w-full"
        @update:model-value="
          (text: string) => (draft = { ...draft, text: String(text) })
        "
      />

      <p v-else-if="draft.mode === 'default'" class="text-sm text-muted">
        {{ fallback || t('settings.screens.none') }}
      </p>
    </div>
  </UFormField>
</template>
