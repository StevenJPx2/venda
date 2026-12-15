<script setup lang="ts">
import { useText } from '@venda/admin';
import { shallowRef } from 'vue';
import type { MediaLibraryState } from './media';

// What to do with the selected files: move them to a folder, or delete them.
const props = defineProps<{
  ids: ReadonlyArray<string>;
  library: MediaLibraryState;
}>();
const emit = defineEmits<{ all: []; done: [] }>();
const moving = shallowRef(false);
const deleting = shallowRef(false);
const into = shallowRef('');
const { t, tn } = useText();

async function act(what: 'move' | 'delete') {
  await props.library.bulk(
    props.ids,
    what,
    what === 'move' ? into.value : undefined
  );

  if (props.library.action.error.value) return;

  moving.value = false;
  deleting.value = false;
  emit('done');
}
</script>

<template>
  <div
    class="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-default px-3 py-2"
    role="toolbar"
    :aria-label="t('kit.bulk.toolbar')"
  >
    <span class="text-sm text-muted">{{
      tn('kit.bulk.selected', ids.length)
    }}</span>

    <UButton
      :label="t('kit.bulk.select-all')"
      size="sm"
      color="neutral"
      variant="ghost"
      @click="emit('all')"
    />

    <span class="flex-1" />

    <UButton
      :label="t('kit.bulk.move-to')"
      icon="i-lucide-folder-input"
      size="sm"
      color="neutral"
      variant="outline"
      :disabled="ids.length === 0"
      @click="moving = true"
    />

    <UButton
      :label="t('kit.delete')"
      icon="i-lucide-trash-2"
      size="sm"
      color="error"
      variant="ghost"
      :disabled="ids.length === 0"
      @click="deleting = true"
    />
  </div>

  <UModal v-model:open="moving" :title="tn('kit.bulk.move-title', ids.length)">
    <template #body>
      <form class="grid gap-4" @submit.prevent="act('move')">
        <UFormField :label="t('kit.folder')" :help="t('kit.bulk.folder-help')">
          <UInput v-model="into" class="w-full font-mono" autofocus />
        </UFormField>

        <p
          v-if="library.action.error.value"
          role="alert"
          class="text-sm text-error"
        >
          {{ library.action.error.value }}
        </p>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('kit.cancel')"
            color="neutral"
            variant="ghost"
            @click="moving = false"
          />

          <UButton
            type="submit"
            :label="t('kit.bulk.move')"
            :loading="library.action.busy.value"
          />
        </div>
      </form>
    </template>
  </UModal>

  <AdminConfirm
    v-model:open="deleting"
    :title="tn('kit.bulk.delete-title', ids.length)"
    :description="t('kit.bulk.delete-description')"
    :label="t('kit.delete')"
    :busy="library.action.busy.value"
    :error="library.action.error.value"
    @confirm="act('delete')"
  />
</template>
