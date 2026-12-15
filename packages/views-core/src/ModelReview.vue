<script setup lang="ts">
import { useText } from '@venda/admin';
import type { ModelChange } from '@venda/contract';

// What saving a model does, from its preview, and the entries that keep it
// from saving at all.
defineProps<{
  change: ModelChange | undefined;
  lines: ReadonlyArray<string>;
  busy: boolean;
  error: string;
}>();

const open = defineModel<boolean>('open', { default: false });

defineEmits<{ confirm: [] }>();

const { t } = useText();
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('settings.review.title')"
    :description="t('settings.review.description')"
    :dismissible="!busy"
  >
    <template #body>
      <div class="grid gap-4">
        <ul class="grid gap-1 text-sm list-disc pl-5">
          <li v-for="line in lines" :key="line">{{ line }}</li>
        </ul>

        <div v-if="change?.refused.length" class="grid gap-2">
          <p class="text-sm font-medium text-error">
            {{ t('settings.review.refused') }}
          </p>

          <ul class="grid gap-1 text-sm">
            <li v-for="entry in change.refused" :key="entry.path">
              <span class="font-mono">{{ entry.path }}</span
              >:
              {{ entry.message }}
            </li>
          </ul>
        </div>

        <p v-if="error" role="alert" class="text-sm text-error">
          {{ error }}
        </p>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('settings.common.cancel')"
            color="neutral"
            variant="ghost"
            :disabled="busy"
            @click="open = false"
          />

          <UButton
            :label="t('settings.common.save')"
            :loading="busy"
            :disabled="Boolean(change?.refused.length)"
            @click="$emit('confirm')"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
