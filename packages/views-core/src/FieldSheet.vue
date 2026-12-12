<script setup lang="ts">
import { computed } from 'vue';
import { picked, TYPE_ITEMS, type FieldDraft } from './model';

// One field's settings: its key, type, words and its type's own limits.
const field = defineModel<FieldDraft>({ required: true });

const set = (change: Partial<FieldDraft>) => {
  field.value = { ...field.value, ...change };
};

const chooseType = (value: string) => {
  const type = picked(TYPE_ITEMS, value);

  if (!type) return;

  // A number's limits are not a text's length.
  const same = (type === 'number') === (field.value.type === 'number');

  set(same ? { type } : { type, min: '', max: '' });
};

const limited = computed(() =>
  ['text', 'textarea', 'number'].includes(field.value.type)
);
</script>

<template>
  <div class="grid gap-4">
    <UFormField
      label="Key"
      :help="
        field.from !== null && field.from !== field.key
          ? `Renamed from ${field.from}; entries are moved with it.`
          : 'The name in each file. Starts with a lowercase letter.'
      "
    >
      <UInput
        :model-value="field.key"
        class="w-full font-mono"
        @update:model-value="value => set({ key: String(value) })"
      />
    </UFormField>

    <UFormField label="Type">
      <USelect
        :model-value="field.type"
        :items="TYPE_ITEMS"
        class="w-full"
        @update:model-value="value => chooseType(String(value))"
      />
    </UFormField>

    <UFormField label="Label" help="Shown above the input; the key if blank.">
      <UInput
        :model-value="field.label"
        class="w-full"
        @update:model-value="value => set({ label: String(value) })"
      />
    </UFormField>

    <UFormField label="Help" help="A line under the input, like this one.">
      <UInput
        :model-value="field.help"
        class="w-full"
        @update:model-value="value => set({ help: String(value) })"
      />
    </UFormField>

    <USwitch
      :model-value="field.required"
      label="Required"
      @update:model-value="value => set({ required: value === true })"
    />

    <UFormField v-if="field.type === 'number'" label="Smallest">
      <UInput
        :model-value="field.min"
        inputmode="decimal"
        class="w-full"
        @update:model-value="value => set({ min: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="limited"
      :label="field.type === 'number' ? 'Largest' : 'Most characters'"
    >
      <UInput
        :model-value="field.max"
        inputmode="decimal"
        class="w-full"
        @update:model-value="value => set({ max: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="field.type === 'select'"
      label="Options"
      help="One per line."
    >
      <UTextarea
        :model-value="field.options"
        autoresize
        class="w-full"
        @update:model-value="value => set({ options: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="field.type === 'relation'"
      label="Collection"
      help="The folder of the collection its entries come from."
    >
      <UInput
        :model-value="field.to"
        class="w-full"
        @update:model-value="value => set({ to: String(value) })"
      />
    </UFormField>
  </div>
</template>
