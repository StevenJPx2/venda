<script setup lang="ts">
// Buttons that move a row up or down, or remove it, named for the row.
defineProps<{ index: number; count: number; name: string }>();

defineEmits<{ move: [to: number]; remove: [] }>();
</script>

<template>
  <UButton
    icon="i-lucide-arrow-up"
    color="neutral"
    variant="ghost"
    :aria-label="`Move ${name} up`"
    :disabled="index === 0"
    @click="$emit('move', index - 1)"
  />

  <UButton
    icon="i-lucide-arrow-down"
    color="neutral"
    variant="ghost"
    :aria-label="`Move ${name} down`"
    :disabled="index === count - 1"
    @click="$emit('move', index + 1)"
  />

  <UButton
    icon="i-lucide-x"
    color="neutral"
    variant="ghost"
    :aria-label="`Remove ${name}`"
    @click="$emit('remove')"
  />
</template>
