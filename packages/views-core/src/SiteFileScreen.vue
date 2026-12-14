<script setup lang="ts">
import type { SiteDocument } from '@venda/contract';

// The frame of a screen that edits site.ts: its header with Save, loading and
// its errors, and what to do when the file changed elsewhere.
defineProps<{
  title: string;
  document: SiteDocument | undefined;
  busy: boolean;
  error: string;
  saving: boolean;
  saveError: string;
  saved: boolean;
  conflict: boolean;
}>();

defineEmits<{ save: []; reload: [] }>();
</script>

<template>
  <AdminScreenHeader :title="title">
    <span v-if="saved" class="text-xs text-muted" role="status">Saved</span>

    <UButton
      label="Save"
      :loading="saving"
      :disabled="!document"
      @click="$emit('save')"
    />
  </AdminScreenHeader>

  <AdminFeedback
    v-if="!document"
    :busy="busy"
    :error="error"
    @retry="$emit('reload')"
  />

  <UAlert
    v-if="conflict"
    class="mb-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-git-compare"
    title="site.ts changed elsewhere"
    description="Someone changed the file since you opened this page, so nothing was saved. Load their version, then make your change again."
    :actions="[{ label: 'Load their version', onClick: () => $emit('reload') }]"
  />

  <p v-else-if="saveError" role="alert" class="mb-6 text-sm text-error">
    {{ saveError }}
  </p>

  <slot v-if="document" />
</template>
