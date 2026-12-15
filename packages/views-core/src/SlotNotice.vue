<script setup lang="ts">
import { useText } from '@venda/admin';
import { computed } from 'vue';
import type { Shown } from './slots';

// Says plainly when a collection's chosen view or editor is not installed.
const props = defineProps<{
  shown: Shown;
  part: 'view' | 'editor';
  kind: string;
}>();

const { t } = useText();

const message = computed(() => {
  const { missing, label, component } = props.shown;
  const key = `content.slots.${props.part}`;

  if (missing)
    return label
      ? t(`${key}-replaced`, { missing, label })
      : t(`${key}-missing`, { missing });

  return component
    ? ''
    : t(`${key}-none`, { kind: t(`content.kinds.${props.kind}`) });
});
</script>

<template>
  <p v-if="message" role="status" class="slot-notice">{{ message }}</p>
</template>
