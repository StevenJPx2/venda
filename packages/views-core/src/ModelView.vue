<script setup lang="ts">
import { useAdmin, useAdminAction, useAdminResource } from '@venda/admin';
import type { ModelChange, ModelDocument } from '@venda/contract';
import { computed, onMounted, shallowRef } from 'vue';
import { tagOf } from './autosave';
import FieldList from './FieldList.vue';
import FieldSheet from './FieldSheet.vue';
import {
  draftProblem,
  loadedDraft,
  modelJson,
  newField,
  renamesOf,
  reviewLines,
  type FieldDraft,
  type ModelDraft
} from './model';
import ModelReview from './ModelReview.vue';
import ModelSettings from './ModelSettings.vue';

// One collection's model. Saving first shows what the change does to the
// entries (a preview), then writes config.ts and every entry it moves at once.
// A change made elsewhere since loading is reported, never overwritten.
const props = defineProps<{ params: Record<string, string> }>();
const collection = props.params.collection ?? '';
const admin = useAdmin();
const action = useAdminAction();
const document = useAdminResource(() =>
  admin.request(admin.api.models.get({ params: { collection } }))
);
const draft = shallowRef<ModelDraft>();
const saved = shallowRef<ReadonlyArray<FieldDraft>>([]);
const unreadable = shallowRef('');
const conflict = shallowRef(false);
const done = shallowRef(false);

const sheet = shallowRef<FieldDraft>(newField());
const sheetAt = shallowRef<number>();
const sheetOpen = shallowRef(false);
const change = shallowRef<ModelChange>();
const reviewOpen = shallowRef(false);
const removeOpen = shallowRef(false);

function fill(model: ModelDocument) {
  const read = loadedDraft(model);

  document.data.value = model;
  conflict.value = false;
  unreadable.value = read.unreadable;
  draft.value = read.draft;
  saved.value = read.fields;
}

async function load() {
  await document.reload();

  if (document.data.value) fill(document.data.value);
}

onMounted(load);

function edit(index: number | undefined) {
  sheetAt.value = index;
  sheet.value =
    index === undefined
      ? newField()
      : (draft.value?.fields[index] ?? newField());
  sheetOpen.value = true;
}

function keep() {
  const current = draft.value;
  const at = sheetAt.value;

  if (!current) return;

  draft.value = {
    ...current,
    fields:
      at === undefined
        ? [...current.fields, sheet.value]
        : current.fields.map((field, index) =>
            index === at ? sheet.value : field
          )
  };
  sheetOpen.value = false;
}

const send = (preview: boolean) => {
  const model = document.data.value;
  const current = draft.value;

  if (!model || !current) return Promise.reject(new Error('Nothing loaded.'));

  return admin
    .request(
      admin.api.models.save({
        params: { collection },
        payload: {
          model: modelJson(current),
          baseSha: model.sha,
          renames: renamesOf(current),
          preview
        }
      })
    )
    .catch((cause: unknown) => {
      conflict.value = tagOf(cause) === 'Conflict';

      throw cause;
    });
};

const review = () =>
  action.perform(async () => {
    done.value = false;

    const problem = draft.value && draftProblem(draft.value);

    if (problem) throw new Error(problem);

    change.value = await send(true);
    reviewOpen.value = true;
  });

const confirm = () =>
  action.perform(async () => {
    await send(false);
    reviewOpen.value = false;
    await load();
    done.value = true;
  });

const remove = () =>
  action.perform(async () => {
    const model = document.data.value;

    if (!model) return;

    await admin.request(
      admin.api.models.delete({
        params: { collection },
        payload: { baseSha: model.sha }
      })
    );
    removeOpen.value = false;
    await admin.navigate('/settings/collections');
  });

const lines = computed(() =>
  change.value && document.data.value && draft.value
    ? reviewLines(change.value, document.data.value, saved.value, draft.value)
    : []
);
const counts = computed(() => {
  const model = document.data.value;

  return model
    ? `content/${collection}/ · ${model.entries} entries, ${model.saved} with saved edits, ${model.trashed} in Trash`
    : undefined;
});
</script>

<template>
  <AdminScreenHeader
    :title="draft?.name || collection"
    :description="counts"
    :back="{ to: '/settings/collections', label: 'Collections' }"
  >
    <span v-if="done" class="text-xs text-muted" role="status">Saved</span>

    <UButton
      label="Delete"
      color="neutral"
      variant="ghost"
      :disabled="!document.data.value"
      @click="removeOpen = true"
    />

    <UButton
      label="Save"
      :loading="action.busy.value && !reviewOpen"
      :disabled="!draft"
      @click="review"
    />
  </AdminScreenHeader>

  <AdminFeedback
    v-if="!document.data.value"
    :busy="document.busy.value"
    :error="document.error.value"
    @retry="load"
  />

  <UAlert
    v-if="conflict"
    class="mb-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-git-compare"
    title="This collection changed elsewhere"
    description="Its model or entries changed since you opened this page, so nothing was saved. Load the current model, then make your change again."
    :actions="[{ label: 'Load the current model', onClick: load }]"
  />

  <p
    v-else-if="action.error.value && !reviewOpen && !removeOpen"
    role="alert"
    class="mb-6 text-sm text-error"
  >
    {{ action.error.value }}
  </p>

  <p v-if="unreadable" role="alert" class="mb-6 text-sm text-error">
    config.ts cannot be edited here: {{ unreadable }}
  </p>

  <form v-if="draft" class="entry-form" @submit.prevent="review">
    <ModelSettings v-model="draft" />

    <div class="mt-6 flex items-center justify-between">
      <h2 class="text-sm font-medium text-highlighted">Fields</h2>

      <UButton
        label="Add field"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        @click="edit(undefined)"
      />
    </div>

    <FieldList
      :model-value="draft.fields"
      @update:model-value="fields => draft && (draft = { ...draft, fields })"
      @edit="edit"
    />
  </form>

  <USlideover
    v-model:open="sheetOpen"
    side="right"
    :title="sheetAt === undefined ? 'New field' : 'Field'"
    description="Changes apply when you save the model."
    :ui="{ content: 'max-w-sm' }"
  >
    <template #body>
      <form class="grid gap-6" @submit.prevent="keep">
        <FieldSheet v-model="sheet" />

        <div class="flex justify-end gap-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            @click="sheetOpen = false"
          />

          <UButton type="submit" label="Done" />
        </div>
      </form>
    </template>
  </USlideover>

  <ModelReview
    v-model:open="reviewOpen"
    :change="change"
    :lines="lines"
    :busy="action.busy.value"
    :error="action.error.value"
    @confirm="confirm"
  />

  <AdminConfirm
    v-model:open="removeOpen"
    :title="`Delete ${draft?.name || collection}?`"
    description="This removes its config.ts. It works only when the collection has no entries, including none in Trash."
    label="Delete"
    :busy="action.busy.value"
    :error="action.error.value"
    @confirm="remove"
  />
</template>
