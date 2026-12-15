<script setup lang="ts">
import { slugOf, useAdmin, useAdminAction, useText } from '@venda/admin';
import { computed, shallowRef, watch } from 'vue';
import DialogFooter from './DialogFooter.vue';
import { kindItems, picked, type Kind } from './model';

// Adds a collection: its name suggests the folder, until the folder is typed.
// Posts and pages start with a title and a body; it opens in the model editor.
const admin = useAdmin();
const action = useAdminAction();
const { t } = useText();
const kinds = computed(() => kindItems(t));
const open = shallowRef(false);
const name = shallowRef('');
const folder = shallowRef('');
const folderEdited = shallowRef(false);
const kind = shallowRef<Kind>('posts');

watch(name, value => {
  if (!folderEdited.value) folder.value = slugOf(value);
});

watch(open, isOpen => {
  if (!isOpen) return;

  name.value = '';
  folder.value = '';
  folderEdited.value = false;
  kind.value = 'posts';
  action.error.value = '';
});

function chooseKind(value: string) {
  kind.value = picked(kinds.value, value) ?? kind.value;
}

const create = () =>
  action.perform(async () => {
    await admin.request(
      admin.api.models.create({
        payload: {
          folder: folder.value,
          name: name.value.trim(),
          kind: kind.value
        }
      })
    );

    open.value = false;
    await admin.navigate(
      `/settings/collections/${encodeURIComponent(folder.value)}`
    );
  });
</script>

<template>
  <UButton
    :label="t('settings.new-collection.title')"
    icon="i-lucide-plus"
    @click="open = true"
  />

  <UModal
    v-model:open="open"
    :title="t('settings.new-collection.title')"
    :description="t('settings.new-collection.description')"
    :dismissible="!action.busy.value"
  >
    <template #body>
      <form class="grid gap-4" @submit.prevent="create">
        <UFormField :label="t('settings.collection.name')">
          <UInput v-model="name" autofocus class="w-full" />
        </UFormField>

        <UFormField
          :label="t('settings.new-collection.folder')"
          :help="t('settings.new-collection.folder-help')"
        >
          <UInput
            v-model="folder"
            class="w-full"
            @update:model-value="folderEdited = true"
          />
        </UFormField>

        <UFormField :label="t('settings.collection.kind')">
          <USelect
            :model-value="kind"
            :items="kinds"
            class="w-full"
            @update:model-value="(value: string) => chooseKind(String(value))"
          />
        </UFormField>

        <DialogFooter
          :label="t('settings.new-collection.create')"
          :error="action.error.value"
          :busy="action.busy.value"
          :disabled="!folder || !name.trim()"
          @cancel="open = false"
        />
      </form>
    </template>
  </UModal>
</template>
