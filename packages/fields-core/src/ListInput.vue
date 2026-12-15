<script setup lang="ts">
import { useFieldInputs, useText, type FieldValue } from '@venda/admin';
import { computed, shallowRef, watch } from 'vue';
import { itemsOf, type FieldProps } from './values';

// A list: an input of the type it repeats for each item, which can be added,
// moved and removed. Blank items stay on screen while they are typed in, but
// are left out of the value; an empty list unsets the field.
const props = defineProps<FieldProps>();
const emit = defineEmits<{
  'update:modelValue': [value: FieldValue[] | null];
}>();
const inputFor = useFieldInputs();
const { t } = useText();
const numbered = (index: number) => ({ number: String(index + 1) });
const input = computed(() =>
  props.field.items ? inputFor(props.field.items.type) : undefined
);

const rows = shallowRef<ReadonlyArray<FieldValue | null>>(
  itemsOf(props.modelValue)
);

const filled = (items: ReadonlyArray<FieldValue | null>) =>
  items.filter(item => item !== null);

// A value from outside (another save, a restore) replaces the rows.
watch(
  () => props.modelValue,
  value => {
    if (JSON.stringify(itemsOf(value)) !== JSON.stringify(filled(rows.value)))
      rows.value = itemsOf(value);
  }
);

function send(next: ReadonlyArray<FieldValue | null>) {
  rows.value = next;

  const items = filled(next);

  emit('update:modelValue', items.length ? items : null);
}

const setAt = (index: number, value: FieldValue | null) =>
  send(rows.value.map((each, at) => (at === index ? value : each)));

function move(from: number, to: number) {
  const next = [...rows.value];
  const [item] = next.splice(from, 1);

  next.splice(to, 0, item ?? null);
  send(next);
}

const remove = (index: number) =>
  send(rows.value.filter((_, at) => at !== index));
</script>

<template>
  <div class="grid gap-2">
    <p v-if="!input" class="text-sm text-muted">
      {{ t('fields.list.no-input', { type: field.items?.type ?? '' }) }}
    </p>

    <template v-else>
      <div
        v-for="(row, index) in rows"
        :key="index"
        class="flex items-start gap-1"
      >
        <component
          :is="input"
          class="min-w-0 flex-1"
          :field="field.items"
          :model-value="row"
          :readonly="readonly"
          @update:model-value="
            (value: FieldValue | null) => setAt(index, value)
          "
        />

        <template v-if="!readonly">
          <UButton
            icon="i-lucide-arrow-up"
            color="neutral"
            variant="ghost"
            :aria-label="t('fields.list.move-up', numbered(index))"
            :disabled="index === 0"
            @click="move(index, index - 1)"
          />

          <UButton
            icon="i-lucide-arrow-down"
            color="neutral"
            variant="ghost"
            :aria-label="t('fields.list.move-down', numbered(index))"
            :disabled="index === rows.length - 1"
            @click="move(index, index + 1)"
          />

          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            :aria-label="t('fields.list.remove', numbered(index))"
            @click="remove(index)"
          />
        </template>
      </div>

      <UButton
        v-if="!readonly"
        :label="t('fields.list.add')"
        icon="i-lucide-plus"
        size="sm"
        color="neutral"
        variant="outline"
        class="w-fit"
        @click="send([...rows, null])"
      />
    </template>
  </div>
</template>
