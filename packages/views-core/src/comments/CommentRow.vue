<script setup lang="ts">
import { useText } from '@venda/admin';
import type { Comment, CommentStatus } from '@venda/contract';

// A comment with where it was left, and the moves out of its status.
defineProps<{ comment: Comment; busy: boolean }>();

const emit = defineEmits<{
  set: [status: CommentStatus];
  remove: [];
}>();
const { t, locale } = useText();

const when = (iso: string) =>
  new Date(iso).toLocaleString(locale(), {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
</script>

<template>
  <div class="comment-row">
    <div class="min-w-0">
      <p class="font-medium">
        {{ comment.name }}
        <span v-if="comment.email" class="text-sm text-muted">
          · {{ comment.email }}
        </span>
      </p>

      <p class="text-sm text-muted">
        {{ t('content.comments.on') }}
        <ULink :to="`/content/${comment.collection}/${comment.slug}`">
          {{ comment.collection }}/{{ comment.slug }}
        </ULink>
        · {{ when(comment.createdAt) }}
      </p>

      <p class="mt-2 whitespace-pre-line break-words">{{ comment.body }}</p>
    </div>

    <div class="flex shrink-0 gap-1">
      <UButton
        v-if="comment.status !== 'approved'"
        :label="t('content.comments.approve')"
        icon="i-lucide-check"
        color="neutral"
        variant="outline"
        size="sm"
        :disabled="busy"
        @click="emit('set', 'approved')"
      />

      <UButton
        v-if="comment.status !== 'spam'"
        :label="t('content.comments.spam')"
        icon="i-lucide-shield-alert"
        color="neutral"
        variant="ghost"
        size="sm"
        :disabled="busy"
        @click="emit('set', 'spam')"
      />

      <UButton
        :label="t('content.comments.delete')"
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        size="sm"
        :disabled="busy"
        @click="emit('remove')"
      />
    </div>
  </div>
</template>

<style scoped>
.comment-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 18px 12px;
  border-bottom: 1px solid var(--ui-border);
}
</style>
