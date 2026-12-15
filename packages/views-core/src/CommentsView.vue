<script setup lang="ts">
import { useText } from '@venda/admin';
import { computed } from 'vue';
import CommentRow from './comments/CommentRow.vue';
import { useComments } from './comments/use-comments';

const { status, comments, action, set, remove } = useComments();
const { t } = useText();

const tabs = computed(() => [
  { label: t('content.comments.waiting'), value: 'pending' },
  { label: t('content.comments.approved'), value: 'approved' },
  { label: t('content.comments.spam'), value: 'spam' }
]);
</script>

<template>
  <AdminScreenHeader :title="t('content.comments.title')">
    <UButton
      :label="t('content.refresh')"
      icon="i-lucide-refresh-cw"
      color="neutral"
      variant="ghost"
      :loading="comments.busy.value"
      @click="comments.reload"
    />
  </AdminScreenHeader>

  <UTabs v-model="status" :items="tabs" :content="false" class="mb-4" />

  <p v-if="action.error.value" role="alert" class="text-sm text-error mb-4">
    {{ action.error.value }}
  </p>

  <AdminFeedback
    :busy="comments.busy.value"
    :error="comments.error.value"
    :empty="comments.data.value?.length === 0"
    :title="t('content.comments.empty-title')"
    :description="t('content.comments.empty-description')"
    @retry="comments.reload"
  />

  <div v-if="comments.data.value" class="list-surface">
    <CommentRow
      v-for="comment in comments.data.value"
      :key="comment.id"
      :comment="comment"
      :busy="action.busy.value"
      @set="next => set(comment, next)"
      @remove="remove(comment)"
    />
  </div>
</template>
