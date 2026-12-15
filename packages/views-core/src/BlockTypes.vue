<script setup lang="ts">
import { useText } from '@venda/admin';
import { STANDARD_BLOCKS } from '@venda/content';
import { Option, Schema } from 'effect';
import { computed } from 'vue';
import type { BlockDraft } from './model';

// A blocks field's types: added from the standard ones, or removed. A type's
// own fields are config.ts's to change; every blocks field also takes a
// section and a list of latest entries.
const props = defineProps<{ modelValue: ReadonlyArray<BlockDraft> }>();
const emit = defineEmits<{
  'update:modelValue': [value: ReadonlyArray<BlockDraft>];
}>();

const { t, or } = useText();

const toJson = Schema.decodeUnknownSync(Schema.Json);

const labelIn = Schema.decodeUnknownOption(
  Schema.Struct({ label: Schema.String })
);

const labelOf = (draft: BlockDraft) =>
  or(
    `blocks.${draft.type}.label`,
    Option.getOrElse(
      Option.map(labelIn(draft.block), block => block.label),
      () => draft.type
    )
  );

const library = computed(() =>
  Object.entries(STANDARD_BLOCKS).flatMap(([type, block]) =>
    props.modelValue.some(each => each.type === type)
      ? []
      : [
          {
            label: or(`blocks.${type}.label`, block.label),
            onSelect: () =>
              emit('update:modelValue', [
                ...props.modelValue,
                { type, block: toJson(block) }
              ])
          }
        ]
  )
);

const remove = (type: string) =>
  emit(
    'update:modelValue',
    props.modelValue.filter(each => each.type !== type)
  );
</script>

<template>
  <div class="grid gap-2">
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-medium text-highlighted">
        {{ t('settings.blocks.title') }}
      </p>

      <UDropdownMenu :items="library" :disabled="library.length === 0">
        <UButton
          :label="t('settings.common.add')"
          icon="i-lucide-plus"
          size="sm"
          color="neutral"
          variant="outline"
          :disabled="library.length === 0"
        />
      </UDropdownMenu>
    </div>

    <ul class="grid gap-1">
      <li
        v-for="draft in modelValue"
        :key="draft.type"
        class="flex items-center justify-between gap-2 rounded-md border border-default px-3 py-1.5 text-sm"
      >
        <span>
          {{ labelOf(draft) }}
          <span class="font-mono text-muted">{{ draft.type }}</span>
        </span>

        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="t('settings.blocks.remove', { name: labelOf(draft) })"
          @click="remove(draft.type)"
        />
      </li>
    </ul>

    <p class="text-sm text-muted">
      {{ t('settings.blocks.help') }}
    </p>
  </div>
</template>
