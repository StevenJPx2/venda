<script setup lang="ts">
import { slugOf, useAdmin, useAdminAction, useText } from '@venda/admin';
import type { CollectionSummary } from '@venda/contract';
import { computed, shallowRef, watch } from 'vue';
import DialogFooter from './DialogFooter.vue';
import { entryPath } from './entries';

// Starts an entry: a title (when the model has one) suggests its slug, which
// can be changed until the slug is edited by hand. It opens in its editor as
// a new, unpublished copy. A single collection's one entry is always `index`.
const props = defineProps<{ collection: CollectionSummary; label: string }>();
const admin = useAdmin();
const { t } = useText();
const action = useAdminAction();
const open = shallowRef(false);
const title = shallowRef('');
const slug = shallowRef('');
const slugEdited = shallowRef(false);
const single = computed(() => props.collection.kind === 'single');

watch(title, value => {
  if (!single.value && !slugEdited.value) slug.value = slugOf(value);
});

watch(open, isOpen => {
  if (!isOpen) return;

  title.value = '';
  slug.value = single.value ? 'index' : '';
  slugEdited.value = false;
  action.error.value = '';
});

function data(): Record<string, string> {
  const field = props.collection.titleField;

  return field && title.value.trim() ? { [field]: title.value.trim() } : {};
}

const create = () =>
  action.perform(async () => {
    const copy = await admin.request(
      admin.api.contentWrite.create({
        params: { collection: props.collection.slug },
        payload: { slug: slug.value, data: data() }
      })
    );

    open.value = false;
    await admin.navigate(entryPath(copy.collection, copy.slug));
  });
</script>

<template>
  <UButton :label="label" icon="i-lucide-plus" @click="open = true" />

  <UModal
    v-model:open="open"
    :title="label"
    :description="
      t(single ? 'content.new.description-single' : 'content.new.description')
    "
    :dismissible="!action.busy.value"
  >
    <template #body>
      <form class="grid gap-4" @submit.prevent="create">
        <UFormField
          v-if="collection.titleField"
          :label="t('content.new.title')"
        >
          <UInput v-model="title" autofocus class="w-full" />
        </UFormField>

        <UFormField
          :label="t('content.new.slug')"
          :help="t('content.new.slug-help')"
        >
          <UInput
            v-model="slug"
            :disabled="single"
            class="w-full"
            @update:model-value="slugEdited = true"
          />
        </UFormField>

        <DialogFooter
          :label="t('content.new.create')"
          :error="action.error.value"
          :busy="action.busy.value"
          :disabled="!slug"
          @cancel="open = false"
        />
      </form>
    </template>
  </UModal>
</template>
