<script setup lang="ts">
import { useText } from '@venda/admin';
import type { FieldChange } from './history';

// The fields a version had that differ from the copy: then above, now below.
defineProps<{
  changes: ReadonlyArray<FieldChange>;
  readonly: boolean;
}>();

const emit = defineEmits<{ restore: [] }>();
const { t } = useText();
</script>

<template>
  <div
    class="grid gap-2 rounded-md border border-default p-2"
    :aria-label="t('fields.versions.differ')"
  >
    <p v-if="changes.length === 0" class="text-muted">
      {{ t('fields.versions.same') }}
    </p>

    <div v-for="change in changes" :key="change.key" class="grid gap-1">
      <p class="text-xs font-medium text-highlighted">{{ change.label }}</p>

      <p class="rounded bg-error/10 px-2 py-1 break-words">
        {{ change.was || t('fields.versions.empty') }}
      </p>

      <p class="rounded bg-success/10 px-2 py-1 break-words">
        {{ change.is || t('fields.versions.empty') }}
      </p>
    </div>

    <UButton
      :label="t('fields.versions.restore')"
      icon="i-lucide-undo-2"
      size="sm"
      :disabled="readonly"
      @click="emit('restore')"
    />

    <p class="text-xs text-muted">
      {{ t('fields.versions.note') }}
    </p>
  </div>
</template>
