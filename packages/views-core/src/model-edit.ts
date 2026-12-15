// Settings → Collections: one collection's model as a draft, its field
// sheet, and the preview-then-write save. A change made elsewhere since
// loading is reported, never overwritten.
import {
  tagOf,
  useAdmin,
  useAdminAction,
  useAdminResource,
  useText,
  type AdminRuntime,
  type AdminText
} from '@venda/admin';
import type { ModelChange, ModelDocument } from '@venda/contract';
import {
  computed,
  onMounted,
  shallowRef,
  type Ref,
  type ShallowRef
} from 'vue';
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

interface ModelState {
  readonly admin: AdminRuntime;
  readonly text: AdminText;
  readonly action: ReturnType<typeof useAdminAction>;
  readonly document: ReturnType<typeof useAdminResource<ModelDocument>>;
  readonly draft: ShallowRef<ModelDraft | undefined>;
  readonly saved: ShallowRef<ReadonlyArray<FieldDraft>>;
  readonly unreadable: Ref<string>;
  readonly conflict: Ref<boolean>;
  readonly done: Ref<boolean>;
  readonly sheet: Ref<FieldDraft>;
  readonly sheetAt: Ref<number | undefined>;
  readonly sheetOpen: Ref<boolean>;
  readonly change: Ref<ModelChange | undefined>;
  readonly reviewOpen: Ref<boolean>;
  readonly removeOpen: Ref<boolean>;
}

function modelState(collection: string): ModelState {
  const admin = useAdmin();

  return {
    admin,
    text: useText(),
    action: useAdminAction(),
    document: useAdminResource<ModelDocument>(() =>
      admin.request(admin.api.models.get({ params: { collection } }))
    ),
    draft: shallowRef<ModelDraft>(),
    saved: shallowRef<ReadonlyArray<FieldDraft>>([]),
    unreadable: shallowRef(''),
    conflict: shallowRef(false),
    done: shallowRef(false),
    sheet: shallowRef<FieldDraft>(newField()),
    sheetAt: shallowRef<number>(),
    sheetOpen: shallowRef(false),
    change: shallowRef<ModelChange>(),
    reviewOpen: shallowRef(false),
    removeOpen: shallowRef(false)
  };
}

function fill(state: ModelState, model: ModelDocument) {
  const read = loadedDraft(model);

  state.document.data.value = model;
  state.conflict.value = false;
  state.unreadable.value = read.unreadable;
  state.draft.value = read.draft;
  state.saved.value = read.fields;
}

async function loadModel(state: ModelState) {
  await state.document.reload();

  if (state.document.data.value) fill(state, state.document.data.value);
}

function editField(state: ModelState, index: number | undefined) {
  state.sheetAt.value = index;
  state.sheet.value =
    index === undefined
      ? newField()
      : (state.draft.value?.fields[index] ?? newField());
  state.sheetOpen.value = true;
}

function keepField(state: ModelState) {
  const current = state.draft.value;
  const at = state.sheetAt.value;

  if (!current) return;

  state.draft.value = {
    ...current,
    fields:
      at === undefined
        ? [...current.fields, state.sheet.value]
        : current.fields.map((field, index) =>
            index === at ? state.sheet.value : field
          )
  };
  state.sheetOpen.value = false;
}

function sendModel(state: ModelState, collection: string, preview: boolean) {
  const model = state.document.data.value;
  const current = state.draft.value;

  if (!model || !current)
    return Promise.reject(
      new Error(state.text.t('settings.model.nothing-loaded'))
    );

  return state.admin
    .request(
      state.admin.api.models.save({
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
      state.conflict.value = tagOf(cause) === 'Conflict';

      throw cause;
    });
}

function removeModel(state: ModelState, collection: string) {
  return state.action.perform(async () => {
    const model = state.document.data.value;

    if (!model) return;

    await state.admin.request(
      state.admin.api.models.delete({
        params: { collection },
        payload: { baseSha: model.sha }
      })
    );
    state.removeOpen.value = false;
    await state.admin.navigate('/settings/collections');
  });
}

function reviewModel(state: ModelState, collection: string) {
  return state.action.perform(async () => {
    state.done.value = false;

    const problem =
      state.draft.value && draftProblem(state.draft.value, state.text.t);

    if (problem) throw new Error(problem);

    state.change.value = await sendModel(state, collection, true);
    state.reviewOpen.value = true;
  });
}

function confirmModel(
  state: ModelState,
  collection: string,
  load: () => Promise<void>
) {
  return state.action.perform(async () => {
    await sendModel(state, collection, false);
    state.reviewOpen.value = false;
    await load();
    state.done.value = true;
  });
}

function linesOf(state: ModelState) {
  return computed(() =>
    state.change.value && state.document.data.value && state.draft.value
      ? reviewLines(
          state.change.value,
          state.document.data.value,
          state.saved.value,
          state.draft.value,
          state.text
        )
      : []
  );
}

function countsOf(state: ModelState, collection: string) {
  return computed(() => {
    const model = state.document.data.value;

    return model
      ? state.text.t('settings.model.counts', {
          folder: collection,
          entries: String(model.entries),
          saved: String(model.saved),
          trashed: String(model.trashed)
        })
      : undefined;
  });
}

/** The model editor's state and actions for one collection. */
export function useModelView(collection: string) {
  const state = modelState(collection);

  const load = () => loadModel(state);

  onMounted(load);

  return {
    document: state.document,
    draft: state.draft,
    unreadable: state.unreadable,
    conflict: state.conflict,
    done: state.done,
    sheet: state.sheet,
    sheetAt: state.sheetAt,
    sheetOpen: state.sheetOpen,
    change: state.change,
    reviewOpen: state.reviewOpen,
    removeOpen: state.removeOpen,
    action: state.action,
    load,
    edit: (index: number | undefined) => editField(state, index),
    keep: () => keepField(state),
    review: () => reviewModel(state, collection),
    confirm: () => confirmModel(state, collection, load),
    remove: () => removeModel(state, collection),
    lines: linesOf(state),
    counts: countsOf(state, collection)
  };
}
