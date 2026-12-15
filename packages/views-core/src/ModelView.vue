<script setup lang="ts">
import { useText, type ScreenParams } from '@venda/admin';
import FieldList from './FieldList.vue';
import FieldSheet from './FieldSheet.vue';
import ModelReview from './ModelReview.vue';
import ModelSettings from './ModelSettings.vue';
import { useModelView } from './model-edit';

// One collection's model. Saving first shows what the change does to the
// entries (a preview), then writes config.ts and every entry it moves at once.
// A change made elsewhere since loading is reported, never overwritten.
const props = defineProps<{ params: ScreenParams }>();
const collection = props.params.collection ?? '';
const { t, or } = useText();
const {
  document,
  draft,
  unreadable,
  conflict,
  done,
  sheet,
  sheetAt,
  sheetOpen,
  change,
  reviewOpen,
  removeOpen,
  action,
  load,
  edit,
  keep,
  review,
  confirm,
  remove,
  lines,
  counts
} = useModelView(collection);
</script>

<template>
  <AdminScreenHeader
    :title="draft?.name || collection"
    :description="counts"
    :back="{
      to: '/settings/collections',
      label: or('pages.site.collections.title', 'Collections')
    }"
  >
    <span v-if="done" class="text-xs text-muted" role="status">
      {{ t('settings.common.saved') }}
    </span>

    <UButton
      :label="t('settings.common.delete')"
      color="neutral"
      variant="ghost"
      :disabled="!document.data.value"
      @click="removeOpen = true"
    />

    <UButton
      :label="t('settings.common.save')"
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
    :title="t('settings.model.conflict')"
    :description="t('settings.model.conflict-help')"
    :actions="[{ label: t('settings.model.conflict-load'), onClick: load }]"
  />

  <p
    v-else-if="action.error.value && !reviewOpen && !removeOpen"
    role="alert"
    class="mb-6 text-sm text-error"
  >
    {{ action.error.value }}
  </p>

  <p v-if="unreadable" role="alert" class="mb-6 text-sm text-error">
    {{ t('settings.model.unreadable', { problem: unreadable }) }}
  </p>

  <form v-if="draft" class="entry-form" @submit.prevent="review">
    <ModelSettings v-model="draft" />

    <div class="mt-6 flex items-center justify-between">
      <h2 class="text-sm font-medium text-highlighted">
        {{ t('settings.model.fields') }}
      </h2>

      <UButton
        :label="t('settings.model.add-field')"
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
    :title="
      sheetAt === undefined
        ? t('settings.model.field-new')
        : t('settings.model.field-edit')
    "
    :description="t('settings.model.field-help')"
    :ui="{ content: 'max-w-sm' }"
  >
    <template #body>
      <form class="grid gap-6" @submit.prevent="keep">
        <FieldSheet v-model="sheet" />

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('settings.common.cancel')"
            color="neutral"
            variant="ghost"
            @click="sheetOpen = false"
          />

          <UButton type="submit" :label="t('settings.common.done')" />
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
    :title="t('settings.model.delete', { name: draft?.name || collection })"
    :description="t('settings.model.delete-help')"
    :label="t('settings.common.delete')"
    :busy="action.busy.value"
    :error="action.error.value"
    @confirm="remove"
  />
</template>
