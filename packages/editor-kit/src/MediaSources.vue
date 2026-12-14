<script setup lang="ts">
import {
  slotComponent,
  useAdminRegistry,
  type AdminMediaSource
} from '@venda/admin';
import { computed, shallowRef } from 'vue';

// The installed media sources, in an Add menu beside Upload; each opens in a
// dialog with the folder the library shows.
defineProps<{ folder: string }>();

const emit = defineEmits<{ added: [] }>();
const registry = useAdminRegistry();
const chosen = shallowRef<AdminMediaSource>();
const component = computed(() =>
  chosen.value ? slotComponent(chosen.value) : undefined
);

const items = computed(() =>
  registry.mediaSources.map(source => ({
    label: source.label,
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
      label="Add"
      icon="i-lucide-plus"
      trailing-icon="i-lucide-chevron-down"
      color="neutral"
      variant="outline"
    />
  </UDropdownMenu>

  <UModal
    :open="chosen !== undefined"
    :title="chosen?.label ?? ''"
    @update:open="open => (open ? undefined : (chosen = undefined))"
  >
    <template #body>
      <component :is="component" :folder="folder" @added="added" />
    </template>
  </UModal>
</template>
