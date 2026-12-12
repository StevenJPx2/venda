<script setup lang="ts">
import type { BlockProps } from '@venda/admin';
import { computed } from 'vue';

// A callout's controls: its tone. Its text is edited below, in the body.
const props = defineProps<{
  props: BlockProps;
  setProps: (next: BlockProps) => void;
  readonly: boolean;
}>();

const TONES = [
  { label: 'Info', value: 'info' },
  { label: 'Warning', value: 'warn' }
];

const tone = computed(() => (props.props.tone === 'warn' ? 'warn' : 'info'));

function choose(value: string) {
  const picked = TONES.find(each => each.value === value);

  if (picked) props.setProps({ ...props.props, tone: picked.value });
}
</script>

<template>
  <div class="flex items-center gap-2">
    <span class="text-xs font-medium text-muted">Callout</span>

    <USelect
      :model-value="tone"
      :items="TONES"
      size="xs"
      :disabled="readonly"
      aria-label="Callout tone"
      @update:model-value="value => choose(String(value))"
    />
  </div>
</template>
