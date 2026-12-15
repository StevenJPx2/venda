<script setup lang="ts">
import {
  slotComponent,
  useAdminRegistry,
  useText,
  type AdminMediaSource
} from '@venda/admin';
import { computed, shallowRef } from 'vue';

// The installed media sources, in an Add menu beside Upload; each opens in a
// dialog with the folder the library shows.
defineProps<{ folder: string }>();

const emit = defineEmits<{ added: [] }>();
const registry = useAdminRegistry();
const { t, or } = useText();
const labelOf = (source: AdminMediaSource) =>
  or(`media-sources.${source.id}.label`, source.label);
const chosen = shallowRef<AdminMediaSource>();
const component = computed(() =>
  chosen.value ? slotComponent(chosen.value) : undefined
);

const items = computed(() =>
  registry.mediaSources.map(source => ({
    label: labelOf(source),
    icon: source.icon,
    onSelect: () => {
      chosen.value = source;
    }
  }))
);

function added() {
  chosen.value = undefined;
  emit('added');
}
</script>

<template>
  <UDropdownMenu v-if="items.length" :items="items">
    <UButton
      :label="t('kit.sources.add')"
      icon="i-lucide-plus"
      trailing-icon="i-lucide-chevron-down"
      color="neutral"
      variant="outline"
    />
  </UDropdownMenu>

  <UModal
    :open="chosen !== undefined"
    :title="chosen ? labelOf(chosen) : ''"
    @update:open="(open: boolean) => (open ? undefined : (chosen = undefined))"
  >
    <template #body>
      <component :is="component" :folder="folder" @added="added" />
    </template>
  </UModal>
</template>
