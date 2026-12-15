<script setup lang="ts">
import { useText, type BlockProps } from '@venda/admin';
import { computed } from 'vue';

// A callout's controls: its tone. Its text is edited below, in the body.
const props = defineProps<{
  props: BlockProps;
  setProps: (next: BlockProps) => void;
  readonly: boolean;
}>();

const { t } = useText();

const TONES = computed(() => [
  { label: t('writer.callout.info'), value: 'info' },
  { label: t('writer.callout.warn'), value: 'warn' }
]);

const tone = computed(() => (props.props.tone === 'warn' ? 'warn' : 'info'));

function choose(value: string) {
  const picked = TONES.value.find(each => each.value === value);

  if (picked) props.setProps({ ...props.props, tone: picked.value });
}
</script>

<template>
  <div class="flex items-center gap-2">
    <span class="text-xs font-medium text-muted">{{
      t('writer.callout.label')
    }}</span>

    <USelect
      :model-value="tone"
      :items="TONES"
      size="xs"
      :disabled="readonly"
      :aria-label="t('writer.callout.tone')"
      @update:model-value="(value: string) => choose(String(value))"
    />
  </div>
</template>
