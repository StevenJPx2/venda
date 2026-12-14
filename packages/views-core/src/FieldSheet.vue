<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import BlockTypes from './BlockTypes.vue';
import FieldList from './FieldList.vue';
import {
  ITEM_TYPE_ITEMS,
  keysProblem,
  newField,
  picked,
  SUB_TYPE_ITEMS,
  TYPE_ITEMS,
  type FieldDraft,
  type FieldType
} from './model';

// One field's settings: its key, type, words and its type's own limits. A
// group's fields (or a list's group's) open in a sheet of their own, which is
// this one again, `nested` so it offers only the types a group can hold.
const field = defineModel<FieldDraft>({ required: true });
const props = defineProps<{ nested?: boolean }>();

const typeItems = computed(() => (props.nested ? SUB_TYPE_ITEMS : TYPE_ITEMS));

const set = (change: Partial<FieldDraft>) => {
  field.value = { ...field.value, ...change };
};

// A list's settings are its item's.
const shown = computed(() =>
  field.value.type === 'list' ? field.value.of : field.value.type
);

/** The change that gives the settings' type `next`, from `now`. */
function retyped(now: FieldType, next: FieldType): Partial<FieldDraft> {
  // A number's limits are not a text's length.
  return (now === 'number') === (next === 'number') ? {} : { min: '', max: '' };
}

const chooseType = (value: string) => {
  const type = picked(typeItems.value, value);

  if (!type) return;

  const next = type === 'list' ? field.value.of : type;

  set({ type, ...retyped(shown.value, next) });
};

const chooseItem = (value: string) => {
  const of = picked(ITEM_TYPE_ITEMS, value);

  if (of) set({ of, ...retyped(shown.value, of) });
};

const limited = computed(() =>
  ['text', 'textarea', 'number'].includes(shown.value)
);

const sub = shallowRef<FieldDraft>(newField());
const subAt = shallowRef<number>();
const subOpen = shallowRef(false);
const subProblem = shallowRef('');

function editSub(index: number | undefined) {
  subAt.value = index;
  sub.value =
    index === undefined
      ? newField()
      : (field.value.fields[index] ?? newField());
  subProblem.value = '';
  subOpen.value = true;
}

function keepSub() {
  const at = subAt.value;
  const fields =
    at === undefined
      ? [...field.value.fields, sub.value]
      : field.value.fields.map((each, index) =>
          index === at ? sub.value : each
        );

  subProblem.value = keysProblem(fields) ?? '';

  if (subProblem.value) return;

  set({ fields });
  subOpen.value = false;
}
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
        :items="typeItems"
        class="w-full"
        @update:model-value="value => chooseType(String(value))"
      />
    </UFormField>

    <UFormField
      v-if="field.type === 'list'"
      label="Each item"
      help="A group makes each item a row of fields."
    >
      <USelect
        :model-value="field.of"
        :items="ITEM_TYPE_ITEMS"
        class="w-full"
        @update:model-value="value => chooseItem(String(value))"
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

    <UFormField v-if="shown === 'number'" label="Smallest">
      <UInput
        :model-value="field.min"
        inputmode="decimal"
        class="w-full"
        @update:model-value="value => set({ min: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="limited"
      :label="shown === 'number' ? 'Largest' : 'Most characters'"
    >
      <UInput
        :model-value="field.max"
        inputmode="decimal"
        class="w-full"
        @update:model-value="value => set({ max: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="shown === 'select' || shown === 'multiselect'"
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
      v-if="shown === 'relation'"
      label="Collection"
      help="The folder of the collection its entries come from."
    >
      <UInput
        :model-value="field.to"
        class="w-full"
        @update:model-value="value => set({ to: String(value) })"
      />
    </UFormField>

    <USwitch
      v-if="shown === 'relation' && field.type !== 'list'"
      :model-value="field.many"
      label="Several entries"
      description="Keeps a list of entries instead of one."
      @update:model-value="value => set({ many: value === true })"
    />

    <BlockTypes
      v-if="field.type === 'blocks'"
      :model-value="field.blocks"
      @update:model-value="blocks => set({ blocks })"
    />

    <div v-if="shown === 'group'" class="grid gap-2">
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-medium text-highlighted">Fields</p>

        <UButton
          label="Add"
          icon="i-lucide-plus"
          size="sm"
          color="neutral"
          variant="outline"
          @click="editSub(undefined)"
        />
      </div>

      <FieldList
        :model-value="field.fields"
        @update:model-value="fields => set({ fields })"
        @edit="editSub"
      />
    </div>
  </div>

  <UModal
    v-model:open="subOpen"
    :title="
      subAt === undefined ? 'New field in the group' : 'Field in the group'
    "
  >
    <template #body>
      <form class="grid gap-6" @submit.prevent="keepSub">
        <FieldSheet v-model="sub" nested />

        <UAlert v-if="subProblem" color="error" :title="subProblem" />

        <div class="flex justify-end gap-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            @click="subOpen = false"
          />

          <UButton type="submit" label="Done" />
        </div>
      </form>
    </template>
  </UModal>
</template>
