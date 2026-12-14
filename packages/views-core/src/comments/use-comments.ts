import { useAdmin, useAdminAction, useAdminResource } from '@venda/admin';
import type { Comment, CommentStatus } from '@venda/contract';
import { onMounted, ref, watch } from 'vue';

/** One status's comments, newest first, and the moderator's three actions. */
export function useComments() {
  const admin = useAdmin();
  const action = useAdminAction();
  const status = ref<CommentStatus>('pending');
  const api = admin.api.moderation;
  const comments = useAdminResource(() =>
    admin.request(api.list({ query: { status: status.value } }))
  );

  onMounted(comments.reload);
  watch(status, comments.reload);

  const set = (comment: Comment, next: CommentStatus) =>
    action.perform(async () => {
      await admin.request(
        api.set({
          params: { id: comment.id },
          payload: { status: next }
        })
      );
      await comments.reload();
    });

  const remove = (comment: Comment) =>
    action.perform(async () => {
      await admin.request(api.remove({ params: { id: comment.id } }));
      await comments.reload();
    });

  return { status, comments, action, set, remove };
}
