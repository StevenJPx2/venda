<script setup lang="ts">
defineProps<{
  error?: string;
  busy?: boolean;
  empty?: boolean;
  title?: string;
  description?: string;
}>();
defineEmits<{ retry: [] }>();
const { t } = useI18n();
</script>

<template>
  <div
    v-if="error"
    role="alert"
    class="my-6 rounded-lg border border-error/30 p-4"
  >
    <p class="text-sm text-error">{{ error }}</p>

    <UButton
      class="mt-3"
      :label="t('feedback.retry')"
      variant="outline"
      color="neutral"
      @click="$emit('retry')"
    />
  </div>

  <p
    v-else-if="busy"
    role="status"
    class="admin-loading py-8 text-sm text-muted"
  >
    {{ t('feedback.loading') }}
  </p>

  <div v-else-if="empty" class="py-16 text-center">
    <p class="text-highlighted font-medium">
      {{ title ?? t('feedback.empty') }}
    </p>

    <p v-if="description" class="mt-2 text-sm text-muted">{{ description }}</p>
  </div>
</template>
