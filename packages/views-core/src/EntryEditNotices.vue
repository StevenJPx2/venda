<script setup lang="ts">
import { useText } from '@venda/admin';

// What stands between a person and publishing, each with the way out: an
// outside change, someone else's save, a file that no longer fits its
// collection, or an error.
defineProps<{
  conflict: boolean;
  elsewhere: boolean;
  indexProblem: string | null;
  error: string;
}>();

const emit = defineEmits<{
  keepMine: [];
  discardMine: [];
  reload: [];
}>();
const { t } = useText();
</script>

<template>
  <UAlert
    v-if="conflict"
    class="mb-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-git-compare"
    :title="t('content.notices.conflict-title')"
    :description="t('content.notices.conflict-description')"
    :actions="[
      {
        label: t('content.notices.keep-mine'),
        onClick: () => emit('keepMine')
      },
      {
        label: t('content.notices.discard-mine'),
        color: 'neutral',
        variant: 'outline',
        onClick: () => emit('discardMine')
      }
    ]"
  />

  <UAlert
    v-else-if="elsewhere"
    class="mb-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-users"
    :title="t('content.notices.elsewhere-title')"
    :description="t('content.notices.elsewhere-description')"
    :actions="[
      { label: t('content.notices.load-theirs'), onClick: () => emit('reload') }
    ]"
  />

  <p v-if="indexProblem" role="alert" class="mb-6 text-sm text-error">
    {{ t('content.notices.index-problem', { problem: indexProblem }) }}
  </p>

  <!-- A conflict is already explained above, with its way out. -->
  <p
    v-if="error && !conflict && !elsewhere"
    role="alert"
    class="mb-6 text-sm text-error"
  >
    {{ error }}
  </p>
</template>
