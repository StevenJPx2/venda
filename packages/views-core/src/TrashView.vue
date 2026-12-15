<script setup lang="ts">
import { useText } from '@venda/admin';
import TrashList from './trash/TrashList.vue';
import TrashRestoreDialog from './trash/TrashRestoreDialog.vue';
import { ref } from 'vue';
import { useTrash } from './trash/use-trash';

const trash = useTrash();
const { t } = useText();
const confirming = ref(false);
</script>

<template>
  <AdminScreenHeader :title="t('content.trash.title')">
    <UButton
      :label="t('content.refresh')"
      icon="i-lucide-refresh-cw"
      color="neutral"
      variant="ghost"
      :loading="trash.entries.busy.value"
      :disabled="trash.restoreAction.busy.value"
      @click="trash.entries.reload"
    />

    <UButton
      v-if="trash.canEmpty.value && trash.entries.data.value?.items.length"
      :label="t('content.trash.empty')"
      icon="i-lucide-trash-2"
      color="error"
      variant="ghost"
      :loading="trash.emptyAction.busy.value"
      @click="confirming = true"
    />
  </AdminScreenHeader>

  <UModal
    v-model:open="confirming"
    :title="t('content.trash.empty-confirm-title')"
    :description="t('content.trash.empty-confirm-description')"
  >
    <template #footer>
      <UButton
        :label="t('content.cancel')"
        color="neutral"
        variant="ghost"
        @click="confirming = false"
      />

      <UButton
        :label="t('content.trash.empty')"
        color="error"
        :loading="trash.emptyAction.busy.value"
        @click="trash.empty().then(() => (confirming = false))"
      />
    </template>
  </UModal>

  <p
    v-if="trash.emptyAction.error.value"
    role="alert"
    class="text-sm text-error mb-4"
  >
    {{ trash.emptyAction.error.value }}
  </p>

  <AdminFeedback
    :busy="trash.entries.busy.value"
    :error="trash.entries.error.value"
    :empty="trash.entries.data.value?.items.length === 0"
    :title="t('content.trash.empty-title')"
    :description="t('content.trash.empty-description')"
    @retry="trash.entries.reload"
  />

  <TrashList
    v-if="trash.entries.data.value"
    :items="trash.entries.data.value.items"
    :busy="trash.restoreAction.busy.value"
    @restore="trash.pick"
  />

  <p
    v-if="trash.moreAction.error.value"
    role="alert"
    class="text-sm text-error mt-4"
  >
    {{ trash.moreAction.error.value }}
  </p>

  <UButton
    v-if="trash.entries.data.value?.nextCursor"
    :label="t('content.load-more')"
    color="neutral"
    variant="outline"
    class="mt-4"
    :loading="trash.moreAction.busy.value"
    :disabled="trash.entries.busy.value || trash.restoreAction.busy.value"
    @click="trash.more"
  />

  <TrashRestoreDialog
    :entry="trash.selected.value"
    :busy="trash.restoreAction.busy.value"
    :error="trash.restoreAction.error.value"
    @close="trash.selected.value = null"
    @restore="trash.restore"
  />
</template>
