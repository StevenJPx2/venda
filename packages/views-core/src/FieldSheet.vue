<script setup lang="ts">
import { useText } from '@venda/admin';
import { computed, shallowRef } from 'vue';
import BlockTypes from './BlockTypes.vue';
import FieldList from './FieldList.vue';
import {
  itemTypeItems,
  keysProblem,
  newField,
  picked,
  subTypeItems,
  typeItems as allTypeItems,
  type FieldDraft,
  type FieldType
} from './model';

// One field's settings: its key, type, words and its type's own limits. A
// group's fields (or a list's group's) open in a sheet of their own, which is
// this one again, `nested` so it offers only the types a group can hold.
const field = defineModel<FieldDraft>({ required: true });
const props = defineProps<{ nested?: boolean }>();

const { t } = useText();

const typeItems = computed(() =>
  props.nested ? subTypeItems(t) : allTypeItems(t)
);
const itemItems = computed(() => itemTypeItems(t));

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
  const of = picked(itemItems.value, value);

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

  subProblem.value = keysProblem(fields, t) ?? '';

  if (subProblem.value) return;

  set({ fields });
  subOpen.value = false;
}
</script>

<template>
  <div class="grid gap-4">
    <UFormField
      :label="t('settings.field.key')"
      :help="
        field.from !== null && field.from !== field.key
          ? t('settings.field.key-renamed', { key: field.from })
          : t('settings.field.key-help')
      "
    >
      <UInput
        :model-value="field.key"
        class="w-full font-mono"
        @update:model-value="(value: string) => set({ key: String(value) })"
      />
    </UFormField>

    <UFormField :label="t('settings.field.type')">
      <USelect
        :model-value="field.type"
        :items="typeItems"
        class="w-full"
        @update:model-value="(value: string) => chooseType(String(value))"
      />
    </UFormField>

    <UFormField
      v-if="field.type === 'list'"
      :label="t('settings.field.item')"
      :help="t('settings.field.item-help')"
    >
      <USelect
        :model-value="field.of"
        :items="itemItems"
        class="w-full"
        @update:model-value="(value: string) => chooseItem(String(value))"
      />
    </UFormField>

    <UFormField
      :label="t('settings.field.label')"
      :help="t('settings.field.label-help')"
    >
      <UInput
        :model-value="field.label"
        class="w-full"
        @update:model-value="(value: string) => set({ label: String(value) })"
      />
    </UFormField>

    <UFormField
      :label="t('settings.field.help')"
      :help="t('settings.field.help-help')"
    >
      <UInput
        :model-value="field.help"
        class="w-full"
        @update:model-value="(value: string) => set({ help: String(value) })"
      />
    </UFormField>

    <USwitch
      :model-value="field.required"
      :label="t('settings.field.required')"
      @update:model-value="
        (value: boolean) => set({ required: value === true })
      "
    />

    <UFormField v-if="shown === 'number'" :label="t('settings.field.min')">
      <UInput
        :model-value="field.min"
        inputmode="decimal"
        class="w-full"
        @update:model-value="(value: string) => set({ min: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="limited"
      :label="
        shown === 'number'
          ? t('settings.field.max')
          : t('settings.field.max-length')
      "
    >
      <UInput
        :model-value="field.max"
        inputmode="decimal"
        class="w-full"
        @update:model-value="(value: string) => set({ max: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="shown === 'select' || shown === 'multiselect'"
      :label="t('settings.field.options')"
      :help="t('settings.field.options-help')"
    >
      <UTextarea
        :model-value="field.options"
        autoresize
        class="w-full"
        @update:model-value="(value: string) => set({ options: String(value) })"
      />
    </UFormField>

    <UFormField
      v-if="shown === 'relation'"
      :label="t('settings.field.collection')"
      :help="t('settings.field.collection-help')"
    >
      <UInput
        :model-value="field.to"
        class="w-full"
        @update:model-value="(value: string) => set({ to: String(value) })"
      />
    </UFormField>

    <USwitch
      v-if="shown === 'relation' && field.type !== 'list'"
      :model-value="field.many"
      :label="t('settings.field.many')"
      :description="t('settings.field.many-help')"
      @update:model-value="(value: boolean) => set({ many: value === true })"
    />

    <BlockTypes
      v-if="field.type === 'blocks'"
      :model-value="field.blocks"
      @update:model-value="blocks => set({ blocks })"
    />

    <div v-if="shown === 'group'" class="grid gap-2">
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-medium text-highlighted">
          {{ t('settings.field.fields') }}
        </p>

        <UButton
          :label="t('settings.common.add')"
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
      subAt === undefined
        ? t('settings.field.sub-new')
        : t('settings.field.sub-edit')
    "
  >
    <template #body>
      <form class="grid gap-6" @submit.prevent="keepSub">
        <FieldSheet v-model="sub" nested />

        <UAlert v-if="subProblem" color="error" :title="subProblem" />

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('settings.common.cancel')"
            color="neutral"
            variant="ghost"
            @click="subOpen = false"
          />

          <UButton type="submit" :label="t('settings.common.done')" />
        </div>
      </form>
    </template>
  </UModal>
</template>
