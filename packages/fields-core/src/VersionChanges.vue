<script setup lang="ts">
import type { FieldChange } from './history';

// The fields a version had that differ from the copy: then above, now below.
defineProps<{
  changes: ReadonlyArray<FieldChange>;
  readonly: boolean;
}>();

const emit = defineEmits<{ restore: [] }>();
</script>

<template>
  <div
    class="grid gap-2 rounded-md border border-default p-2"
    aria-label="Fields that differ"
  >
    <p v-if="changes.length === 0" class="text-muted">
      Its fields are the same as now.
    </p>

    <div v-for="change in changes" :key="change.key" class="grid gap-1">
      <p class="text-xs font-medium text-highlighted">{{ change.label }}</p>

      <p class="rounded bg-error/10 px-2 py-1 break-words">
        {{ change.was || '(empty)' }}
      </p>

      <p class="rounded bg-success/10 px-2 py-1 break-words">
        {{ change.is || '(empty)' }}
      </p>
    </div>

    <UButton
      label="Restore this version"
      icon="i-lucide-undo-2"
      size="sm"
      :disabled="readonly"
      @click="emit('restore')"
    />

    <p class="text-xs text-muted">
      Its values go into your copy; publish to put them live.
    </p>
  </div>
</template>
