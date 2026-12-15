<script setup lang="ts">
import { useText } from '@venda/admin';
import type { MediaItem } from '@venda/contract';
import { computed } from 'vue';
import { previewOf } from './media';

// An image's focal point: click where the subject is. Crops keep that spot in
// view. Without one, crops keep the middle.
defineProps<{ item: MediaItem }>();

const { t } = useText();

const focus = defineModel<{ readonly x: number; readonly y: number } | null>({
  required: true
});

const round = (value: number) =>
  Math.round(Math.min(Math.max(value, 0), 1) * 100) / 100;

function place(event: MouseEvent) {
  const target = event.currentTarget;

  if (!(target instanceof HTMLElement)) return;

  const box = target.getBoundingClientRect();

  focus.value = {
    x: round((event.clientX - box.left) / box.width),
    y: round((event.clientY - box.top) / box.height)
  };
}

const dot = computed(() =>
  focus.value
    ? { left: `${focus.value.x * 100}%`, top: `${focus.value.y * 100}%` }
    : undefined
);
</script>

<template>
  <div class="grid gap-1">
    <button
      type="button"
      class="relative mx-auto block w-fit cursor-crosshair"
      :aria-label="t('kit.focus.button')"
      @click="place"
    >
      <img
        :src="previewOf(item, 1080)"
        :alt="item.alt"
        class="block max-h-72 w-auto rounded-md"
      />

      <span
        v-if="dot"
        class="pointer-events-none absolute size-5 -translate-1/2 rounded-full border-2 border-white bg-primary/70 shadow"
        :style="dot"
      />
    </button>

    <p class="flex items-center gap-2 text-xs text-muted">
      {{
        focus
          ? t('kit.focus.point', {
              x: String(Math.round(focus.x * 100)),
              y: String(Math.round(focus.y * 100))
            })
          : t('kit.focus.hint')
      }}
      <UButton
        v-if="focus"
        :label="t('kit.focus.reset')"
        size="xs"
        color="neutral"
        variant="link"
        @click="focus = null"
      />
    </p>
  </div>
</template>
