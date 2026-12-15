<script setup lang="ts">
import { useText } from '@venda/admin';

// A dialog form's last lines: its error, Cancel, and the submit button.
defineProps<{
  label: string;
  error: string;
  busy: boolean;
  disabled?: boolean;
}>();

defineEmits<{ cancel: [] }>();

const { t } = useText();
</script>

<template>
  <p v-if="error" role="alert" class="text-sm text-error">
    {{ error }}
  </p>

  <div class="flex justify-end gap-2">
    <UButton
      :label="t('content.cancel')"
      color="neutral"
      variant="ghost"
      :disabled="busy"
      @click="$emit('cancel')"
    />

    <UButton
      type="submit"
      :label="label"
      :loading="busy"
      :disabled="disabled"
    />
  </div>
</template>
