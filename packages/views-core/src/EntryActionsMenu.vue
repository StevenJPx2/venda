<script setup lang="ts">
import { useText } from '@venda/admin';
import { computed, shallowRef, watch } from 'vue';
import {
  entryActions,
  type EntryAction,
  type EntryActionState
} from './entry-actions';

const props = defineProps<
  EntryActionState & {
    busy: boolean;
    error: string;
    /** Plugins' actions, after the entry's own. */
    commands: ReadonlyArray<{
      label: string;
      icon: string;
      onSelect: () => void;
    }>;
  }
>();
const emit = defineEmits<{ discard: []; unpublish: []; trash: [] }>();
const { t } = useText();
const confirming = shallowRef<EntryAction | null>(null);
const open = computed({
  get: () => confirming.value !== null,
  set: value => {
    if (!value) confirming.value = null;
  }
});
const definitions = computed(() => ({
  discard: {
    label: t('content.actions.discard'),
    icon: 'i-lucide-undo-2',
    title: t(
      props.isNew
        ? 'content.actions.discard-new-title'
        : 'content.actions.discard-title'
    ),
    description: t(
      props.isNew
        ? 'content.actions.discard-new-description'
        : 'content.actions.discard-description'
    )
  },
  unpublish: {
    label: t('content.actions.unpublish'),
    icon: 'i-lucide-eye-off',
    title: t('content.actions.unpublish-title'),
    description: t('content.actions.unpublish-description')
  },
  trash: {
    label: t('content.actions.trash'),
    icon: 'i-lucide-trash-2',
    title: t('content.actions.trash-title'),
    description: t('content.actions.trash-description')
  }
}));
const items = computed(() => [
  ...entryActions(props).map(kind => ({
    label:
      kind === 'discard'
        ? t('content.actions.discard-changes')
        : definitions.value[kind].label,
    icon: definitions.value[kind].icon,
    onSelect: () => {
      confirming.value = kind;
    }
  })),
  ...props.commands
]);
const dialog = computed(() =>
  confirming.value ? definitions.value[confirming.value] : undefined
);
const actions = {
  discard: () => emit('discard'),
  unpublish: () => emit('unpublish'),
  trash: () => emit('trash')
};

function confirm() {
  if (confirming.value) actions[confirming.value]();
}

watch(
  () => props.busy,
  (next, previous) => {
    if (previous && !next && !props.error) confirming.value = null;
  }
);
</script>

<template>
  <UDropdownMenu v-if="items.length" :items="items">
    <UButton
      icon="i-lucide-ellipsis"
      color="neutral"
      variant="ghost"
      :aria-label="t('content.actions.more')"
      :disabled="busy"
    />
  </UDropdownMenu>

  <AdminConfirm
    v-if="dialog"
    v-model:open="open"
    :title="dialog.title"
    :description="dialog.description"
    :label="dialog.label"
    :busy="busy"
    :error="error"
    @confirm="confirm"
  />
</template>
