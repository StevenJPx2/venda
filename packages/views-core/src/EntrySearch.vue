<script setup lang="ts">
import { useText } from '@venda/admin';

// The search a browsing view puts above its entries; typing searches.
defineProps<{ loading: boolean }>();

const emit = defineEmits<{ submit: [] }>();
const search = defineModel<string>({ required: true });
const { t } = useText();
</script>

<template>
  <form class="max-w-md flex-1" role="search" @submit.prevent="emit('submit')">
    <UInput
      v-model="search"
      type="search"
      :aria-label="t('content.find.label')"
      :placeholder="t('content.find.label')"
      icon="i-lucide-search"
      :loading="loading"
      class="w-full"
    >
      <template v-if="search" #trailing>
        <UButton
          icon="i-lucide-x"
          :aria-label="t('content.find.clear')"
          color="neutral"
          variant="link"
          size="sm"
          class="-me-1"
          @click="search = ''"
        />
      </template>
    </UInput>
  </form>
</template>
