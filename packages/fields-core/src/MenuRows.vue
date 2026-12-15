<script setup lang="ts">
import { useText } from '@venda/admin';
import { MENU_DEPTH, menuRow, type MenuRow } from './menu';
import MenuLink from './MenuLink.vue';
import RowButtons from './RowButtons.vue';
import { moved } from './values';

// One level of a menu: each item's label and link, moved, removed or given
// items of its own until the menu is as deep as it may be.
const props = defineProps<{
  rows: ReadonlyArray<MenuRow>;
  depth: number;
  readonly: boolean;
}>();
const emit = defineEmits<{ 'update:rows': [rows: ReadonlyArray<MenuRow>] }>();

const { t } = useText();

const send = (rows: ReadonlyArray<MenuRow>) => emit('update:rows', rows);

const change = (id: number, next: Partial<Omit<MenuRow, 'id'>>) =>
  send(props.rows.map(row => (row.id === id ? { ...row, ...next } : row)));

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
          :placeholder="t('fields.menu.item-label')"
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
            :aria-label="
              t('fields.menu.nest', {
                name: row.label || t('fields.menu.this-item')
              })
            "
            @click="nest(row)"
          />

          <RowButtons
            :index="index"
            :count="rows.length"
            :name="row.label || t('fields.menu.item')"
            @move="to => send(moved(rows, index, to))"
            @remove="remove(row.id)"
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
