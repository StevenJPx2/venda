<script setup lang="ts">
import {
  forKind,
  slotComponent,
  useAdminRegistry,
  useText,
  type EntryEdit
} from '@venda/admin';
import type { CollectionSummary } from '@venda/contract';
import { computed } from 'vue';

// The installed panels for this collection's kind, each under its label.
const props = defineProps<{
  collection: CollectionSummary;
  edit: EntryEdit;
}>();
const registry = useAdminRegistry();
const { or } = useText();

const panels = computed(() =>
  forKind(registry.panels, props.collection.kind).map(panel => ({
    id: panel.id,
    label: or(`panels.${panel.id}.label`, panel.label),
    component: slotComponent(panel)
  }))
);
</script>

<template>
  <section v-for="panel in panels" :key="panel.id" class="grid gap-2">
    <h3 class="text-xs font-medium text-muted">{{ panel.label }}</h3>

    <component :is="panel.component" :collection="collection" :edit="edit" />
  </section>
</template>
