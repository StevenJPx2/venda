<script setup lang="ts">
import { useText } from '@venda/admin';

// A dialog's footer: Cancel, and the button that submits the form `form` names.
defineProps<{ label: string; form: string; busy: boolean }>();

defineEmits<{ cancel: [] }>();

const { t } = useText();
</script>

<template>
  <UButton
    :label="t('accounts.cancel')"
    color="neutral"
    variant="ghost"
    :disabled="busy"
    @click="$emit('cancel')"
  />

  <UButton :label="label" type="submit" :form="form" :loading="busy" />
</template>
