<script setup lang="ts">
import { MENU_DEPTH, menuRow, type MenuRow } from './menu';
import MenuLink from './MenuLink.vue';

// One level of a menu: each item's label and link, moved, removed or given
// items of its own until the menu is as deep as it may be.
const props = defineProps<{
  rows: ReadonlyArray<MenuRow>;
  depth: number;
  readonly: boolean;
}>();
const emit = defineEmits<{ 'update:rows': [rows: ReadonlyArray<MenuRow>] }>();

const send = (rows: ReadonlyArray<MenuRow>) => emit('update:rows', rows);

const change = (id: number, next: Partial<Omit<MenuRow, 'id'>>) =>
  send(props.rows.map(row => (row.id === id ? { ...row, ...next } : row)));

function move(from: number, to: number) {
  const next = [...props.rows];
  const [row] = next.splice(from, 1);

  if (row) next.splice(to, 0, row);

  send(next);
}

const remove = (id: number) => send(props.rows.filter(row => row.id !== id));

const nest = (row: MenuRow) =>
  change(row.id, { children: [...row.children, menuRow()] });
</script>

<template>
  <div class="grid gap-2">
    <div v-for="(row, index) in rows" :key="row.id" class="grid gap-2">
      <div class="flex items-start gap-1">
        <UInput
          :model-value="row.label"
          :disabled="readonly"
          placeholder="Label"
          class="w-40 shrink-0"
          @update:model-value="(label: string) => change(row.id, { label })"
        />

        <MenuLink
          class="min-w-0 flex-1"
          :model-value="row.to"
          :readonly="readonly"
          @update:model-value="(to: string) => change(row.id, { to })"
        />

        <template v-if="!readonly">
          <UButton
            v-if="depth < MENU_DEPTH"
            icon="i-lucide-corner-down-right"
            color="neutral"
            variant="ghost"
            :aria-label="`Add an item under ${row.label || 'this item'}`"
            @click="nest(row)"
          />

          <UButton
            icon="i-lucide-arrow-up"
            color="neutral"
            variant="ghost"
            :aria-label="`Move ${row.label || 'item'} up`"
            :disabled="index === 0"
            @click="move(index, index - 1)"
          />

          <UButton
            icon="i-lucide-arrow-down"
            color="neutral"
            variant="ghost"
            :aria-label="`Move ${row.label || 'item'} down`"
            :disabled="index === rows.length - 1"
            @click="move(index, index + 1)"
          />

          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            :aria-label="`Remove ${row.label || 'item'}`"
            @click="remove(row.id)"
          />
        </template>
      </div>

      <MenuRows
        v-if="row.children.length"
        class="ml-6 border-l border-default pl-3"
        :rows="row.children"
        :depth="depth + 1"
        :readonly="readonly"
        @update:rows="children => change(row.id, { children })"
      />
    </div>
  </div>
</template>
