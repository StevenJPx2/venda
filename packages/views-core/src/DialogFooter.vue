<script setup lang="ts">
// A dialog form's last lines: its error, Cancel, and the submit button.
defineProps<{
  label: string;
  error: string;
  busy: boolean;
  disabled?: boolean;
}>();

defineEmits<{ cancel: [] }>();
</script>

<template>
  <p v-if="error" role="alert" class="text-sm text-error">
    {{ error }}
  </p>

  <div class="flex justify-end gap-2">
    <UButton
      label="Cancel"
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
