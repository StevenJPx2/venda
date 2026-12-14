<script setup lang="ts">
import type { EntryRevision } from '@venda/contract';

// An entry's versions, newest first; a removed one has nothing to show.
defineProps<{
  revisions: ReadonlyArray<EntryRevision>;
  picked: number | undefined;
  busy: boolean;
}>();

const emit = defineEmits<{ pick: [revision: EntryRevision] }>();

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
</script>

<template>
  <ul class="grid gap-1">
    <li v-for="revision in revisions" :key="revision.id">
      <button
        type="button"
        class="w-full rounded px-2 py-1 text-left hover:bg-elevated disabled:opacity-60"
        :class="{ 'bg-elevated': picked === revision.id }"
        :disabled="revision.removed || busy"
        @click="emit('pick', revision)"
      >
        <span class="block font-medium">{{ when(revision.createdAt) }}</span>

        <span class="block text-xs text-muted">
          {{ revision.authorName }} ·
          {{ revision.removed ? 'Removed' : revision.message }}
        </span>
      </button>
    </li>
  </ul>
</template>
