<script setup lang="ts">
import type { CollectionSummary, IndexedEntry } from '@venda/contract';
import { forKind, useAdmin, useAdminRegistry, useText } from '@venda/admin';
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { editStateOf, editStatus } from './edit-status';
import { focusNamedField } from './field-focus';
import { useEntryEdit } from './entry-edit';
import EntryEditBar from './EntryEditBar.vue';
import EntryEditNotices from './EntryEditNotices.vue';
import LanguageMenu from './LanguageMenu.vue';
import PreviewButton from './PreviewButton.vue';
import { useCollectionSlots } from './slots';
import SlotNotice from './SlotNotice.vue';

// One entry being edited: its status and actions beside the way back, the
// choices an outside change or another person's save leaves, then the editor
// the collection uses. Edits save themselves; Publish writes the file.
const props = defineProps<{
  collection: CollectionSummary;
  slug: string;
  /** The file as indexed, if it has been; read-only people see this. */
  entry: IndexedEntry | undefined;
}>();

const editing = useEntryEdit(
  props.collection.slug,
  props.slug,
  () => props.entry
);
const { copy, action } = editing;
const admin = useAdmin();
const { t, or } = useText();
const removeGuard = admin.beforeNavigate(editing.flush);
const { editorFor } = useCollectionSlots();
const editor = computed(() => editorFor(props.collection));

const state = computed(() =>
  editStateOf(
    copy.value,
    {
      forbidden: editing.forbidden.value,
      elsewhere: editing.elsewhere.value,
      busy: editing.saving.value || editing.pending.value
    },
    props.entry?.state
  )
);
const changed = computed(() => state.value.dirty || editing.pending.value);

// Leaving the screen saves what is typed; closing the tab first asks.
const warnUnsaved = (event: BeforeUnloadEvent) => {
  if (editing.pending.value || editing.saving.value) event.preventDefault();
};

// The sidebar steps aside for the writing. A single collection's one entry
// is that collection's own screen, so the sidebar stays beside it.
onMounted(() => {
  admin.writing.value = props.collection.kind !== 'single';
  window.addEventListener('beforeunload', warnUnsaved);
  void action.perform(editing.load).then(() => focusNamedField());
});

onBeforeUnmount(() => {
  admin.writing.value = false;
  window.removeEventListener('beforeunload', warnUnsaved);
  removeGuard();
  editing.dispose();
});

// The file's state belongs to the screen; after the file changes it reads it again.
const emit = defineEmits<{ fileChanged: [] }>();

const run = (work: () => Promise<void>) => action.perform(work);

// Plugins' actions on this entry, run on what is typed once it is saved.
const registry = useAdminRegistry();
const commands = computed(() =>
  editing.readonly.value
    ? []
    : forKind(registry.actions, props.collection.kind).map(command => ({
        label: or(`actions.${command.id}.label`, command.label),
        icon: command.icon,
        onSelect: () =>
          run(async () => {
            await editing.flush();
            await command.run({
              admin,
              collection: props.collection,
              slug: props.slug,
              data: editing.edit.data
            });
          })
      }))
);

const writeFile = (work: () => Promise<void>) =>
  run(async () => {
    await work();
    emit('fileChanged');
  });
</script>

<template>
  <div class="entry-bar">
    <slot name="back" />

    <EntryEditBar
      :status="editStatus(state, t)"
      :dot="changed ? 'draft' : entry?.state"
      :can-publish="state.canPublish && !editing.readonly.value"
      :changed="changed"
      :state="entry?.state"
      :editable="!editing.readonly.value"
      :is-new="copy?.baseSha === null"
      :publish-at="editing.publishedAt.value"
      :busy="action.busy.value"
      :error="action.error.value"
      :commands="commands"
      @publish="writeFile(editing.publish)"
      @republish="writeFile(editing.republish)"
      @discard="writeFile(editing.discard)"
      @unpublish="writeFile(editing.unpublish)"
      @trash="run(editing.trash)"
    >
      <LanguageMenu
        v-if="copy"
        :collection="collection.slug"
        :slug="slug"
        :data="copy.data"
        :flush="editing.flush"
      />

      <PreviewButton
        v-if="collection.previewUrl && copy"
        :collection="collection.slug"
        :slug="slug"
        :preview-url="collection.previewUrl"
        :flush="editing.flush"
      />
    </EntryEditBar>
  </div>

  <EntryEditNotices
    :conflict="state.changedOutside && changed"
    :elsewhere="state.elsewhere"
    :index-problem="copy?.indexProblem ?? null"
    :error="action.error.value || editing.error.value"
    @keep-mine="run(editing.keepMine)"
    @discard-mine="writeFile(editing.discard)"
    @reload="run(editing.load)"
  />

  <template v-if="copy || editing.forbidden.value">
    <SlotNotice :shown="editor" part="editor" :kind="collection.kind" />

    <component
      :is="editor.component"
      v-if="editor.component"
      :collection="collection"
      :edit="editing.edit"
    />
  </template>
</template>
