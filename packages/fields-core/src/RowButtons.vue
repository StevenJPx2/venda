<script setup lang="ts">
import { useText } from '@venda/admin';

// Buttons that move a row up or down, or remove it, named for the row.
defineProps<{ index: number; count: number; name: string }>();

defineEmits<{ move: [to: number]; remove: [] }>();

const { t } = useText();
</script>

<template>
  <UButton
    icon="i-lucide-arrow-up"
    color="neutral"
    variant="ghost"
    :aria-label="t('fields.rows.move-up', { name })"
    :disabled="index === 0"
    @click="$emit('move', index - 1)"
  />

  <UButton
    icon="i-lucide-arrow-down"
    color="neutral"
    variant="ghost"
    :aria-label="t('fields.rows.move-down', { name })"
    :disabled="index === count - 1"
    @click="$emit('move', index + 1)"
  />

  <UButton
    icon="i-lucide-x"
    color="neutral"
    variant="ghost"
    :aria-label="t('fields.rows.remove', { name })"
    @click="$emit('remove')"
  />
</template>
