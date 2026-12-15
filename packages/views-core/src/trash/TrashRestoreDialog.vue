<script setup lang="ts">
import { useText } from '@venda/admin';
import type { TrashedEntry } from '@venda/contract';
import { computed } from 'vue';

const props = defineProps<{
  entry: TrashedEntry | null;
  busy: boolean;
  error: string;
}>();
const emit = defineEmits<{ close: []; restore: [] }>();
const { t } = useText();
const open = computed({
  get: () => props.entry !== null,
  set: value => {
    if (!value) emit('close');
  }
});
</script>

<template>
  <AdminConfirm
    v-model:open="open"
    :title="
      t('content.trash.restore-title', {
        name: entry?.title ?? t('content.trash.this-entry')
      })
    "
    :description="t('content.trash.restore-description')"
    :label="t('content.trash.restore-as-draft')"
    :busy="busy"
    :error="error"
    @confirm="emit('restore')"
  />
</template>
