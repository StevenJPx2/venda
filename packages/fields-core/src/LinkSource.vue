<script setup lang="ts">
import { useAdmin, useAdminAction, useText } from '@venda/admin';
import { shallowRef } from 'vue';

// A media source: the file at an address on the web, fetched by the server
// and checked as an upload is.
const props = defineProps<{ folder: string }>();
const emit = defineEmits<{ added: [] }>();
const admin = useAdmin();
const { t } = useText();
const action = useAdminAction();
const url = shallowRef('');

async function add() {
  await action.perform(async () => {
    await admin.request(
      admin.api.media.import({
        payload: { url: url.value, folder: props.folder || undefined }
      })
    );
  });

  if (!action.error.value) emit('added');
}
</script>

<template>
  <form class="grid gap-4" @submit.prevent="add">
    <UFormField :label="t('fields.link.address')" :help="t('fields.link.help')">
      <UInput
        v-model="url"
        type="url"
        placeholder="https://example.com/photo.jpg"
        class="w-full"
        autofocus
        required
      />
    </UFormField>

    <p v-if="action.error.value" role="alert" class="text-sm text-error">
      {{ action.error.value }}
    </p>

    <div class="flex justify-end">
      <UButton
        type="submit"
        :label="t('fields.link.add')"
        :loading="action.busy.value"
      />
    </div>
  </form>
</template>
