<script setup lang="ts">
import { useAdmin, useAdminAction } from '@venda/admin';
import { shallowRef, watch } from 'vue';
import DialogFooter from './DialogFooter.vue';
import { KIND_ITEMS, picked, type Kind } from './model';
import { slugOf } from './text';

// Adds a collection: its name suggests the folder, until the folder is typed.
// Posts and pages start with a title and a body; it opens in the model editor.
const admin = useAdmin();
const action = useAdminAction();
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
  kind.value = picked(KIND_ITEMS, value) ?? kind.value;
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
  <UButton label="New collection" icon="i-lucide-plus" @click="open = true" />

  <UModal
    v-model:open="open"
    title="New collection"
    description="A folder in content/ with its own config.ts."
    :dismissible="!action.busy.value"
  >
    <template #body>
      <form class="grid gap-4" @submit.prevent="create">
        <UFormField label="Name">
          <UInput v-model="name" autofocus class="w-full" />
        </UFormField>

        <UFormField label="Folder" help="Lowercase letters, digits and dashes.">
          <UInput
            v-model="folder"
            class="w-full"
            @update:model-value="folderEdited = true"
          />
        </UFormField>

        <UFormField label="Kind">
          <USelect
            :model-value="kind"
            :items="KIND_ITEMS"
            class="w-full"
            @update:model-value="value => chooseKind(String(value))"
          />
        </UFormField>

        <DialogFooter
          label="Create"
          :error="action.error.value"
          :busy="action.busy.value"
          :disabled="!folder || !name.trim()"
          @cancel="open = false"
        />
      </form>
    </template>
  </UModal>
</template>
