<script setup lang="ts">
import CommentRow from './comments/CommentRow.vue';
import { useComments } from './comments/use-comments';

const { status, comments, action, set, remove } = useComments();

const TABS = [
  { label: 'Waiting', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Spam', value: 'spam' }
] as const;
</script>

<template>
  <AdminScreenHeader title="Comments">
    <UButton
      label="Refresh"
      icon="i-lucide-refresh-cw"
      color="neutral"
      variant="ghost"
      :loading="comments.busy.value"
      @click="comments.reload"
    />
  </AdminScreenHeader>

  <UTabs v-model="status" :items="[...TABS]" :content="false" class="mb-4" />

  <p v-if="action.error.value" role="alert" class="text-sm text-error mb-4">
    {{ action.error.value }}
  </p>

  <AdminFeedback
    :busy="comments.busy.value"
    :error="comments.error.value"
    :empty="comments.data.value?.length === 0"
    title="No comments here"
    description="Readers' comments on collections that take them wait here until you approve them."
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
