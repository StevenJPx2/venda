<script setup lang="ts">
import { useText } from '@venda/admin';
import { shallowRef } from 'vue';
import { moved, typeLabel, type FieldDraft } from './model';

// A model's fields in config.ts order. Drag a row, or use its arrows, to move it.
const fields = defineModel<ReadonlyArray<FieldDraft>>({ required: true });

defineEmits<{ edit: [index: number] }>();

const { t } = useText();

const dragging = shallowRef<number>();

const move = (from: number, to: number) => {
  fields.value = moved(fields.value, from, to);
};

const remove = (index: number) => {
  fields.value = fields.value.filter((_, at) => at !== index);
};

function drop(index: number) {
  if (dragging.value !== undefined) move(dragging.value, index);

  dragging.value = undefined;
}
</script>

<template>
  <div class="list-surface">
    <div
      v-for="(field, index) in fields"
      :key="field.id"
      class="content-row"
      draggable="true"
      :class="{ 'opacity-50': dragging === index }"
      @dragstart="dragging = index"
      @dragend="dragging = undefined"
      @dragover.prevent
      @drop.prevent="drop(index)"
    >
      <UIcon
        name="i-lucide-grip-vertical"
        class="size-4 shrink-0 cursor-grab text-dimmed"
      />

      <div class="min-w-0 flex-1">
        <p class="font-medium text-highlighted break-words">
          {{ field.label || field.key || t('settings.fields.new') }}
        </p>

        <p class="text-xs text-muted mt-1 [overflow-wrap:anywhere]">
          <span class="font-mono">{{ field.key }}</span>
          · {{ typeLabel(field.type, t)
          }}{{ field.required ? ` · ${t('settings.fields.required')}` : '' }}
        </p>
      </div>

      <UButton
        icon="i-lucide-arrow-up"
        color="neutral"
        variant="ghost"
        :aria-label="t('settings.fields.move-up', { key: field.key })"
        :disabled="index === 0"
        @click="move(index, index - 1)"
      />

      <UButton
        icon="i-lucide-arrow-down"
        color="neutral"
        variant="ghost"
        :aria-label="t('settings.fields.move-down', { key: field.key })"
        :disabled="index === fields.length - 1"
        @click="move(index, index + 1)"
      />

      <UButton
        icon="i-lucide-pencil"
        color="neutral"
        variant="ghost"
        :aria-label="t('settings.fields.edit', { key: field.key })"
        @click="$emit('edit', index)"
      />

      <UButton
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        :aria-label="t('settings.fields.remove', { key: field.key })"
        @click="remove(index)"
      />
    </div>
  </div>
</template>
