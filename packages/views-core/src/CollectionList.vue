<script setup lang="ts">
import { useAdmin, useAdminResource, useText } from '@venda/admin';
import { computed, onMounted } from 'vue';
import { byKind, collectionRow, KIND_ICON } from './collections';

// Every collection, in the sidebar's order and with its icons. Under Content
// a row opens the collection and says what it holds in its own words, or
// where its files are; under Settings it opens the model and counts its fields.
const props = defineProps<{ settings: boolean }>();
const admin = useAdmin();
const { t, tn } = useText();
const collections = useAdminResource(() =>
  admin.request(admin.api.adminContent.collections())
);

const rows = computed(() =>
  byKind(collections.data.value ?? []).map(item => ({
    ...item,
    ...collectionRow(item, props.settings, tn)
  }))
);
const empty = computed(() => collections.data.value?.length === 0);

onMounted(collections.reload);
</script>

<template>
  <AdminScreenHeader
    :title="t(settings ? 'content.collections.title' : 'content.title')"
  >
    <slot />
  </AdminScreenHeader>

  <AdminFeedback
    :busy="collections.busy.value"
    :error="collections.error.value"
    :empty="empty"
    :title="t('content.collections.empty-title')"
    :description="
      t(
        settings
          ? 'content.collections.empty-settings'
          : 'content.collections.empty-content'
      )
    "
    @retry="collections.reload"
  />

  <div class="list-surface">
    <NuxtLink
      v-for="item in rows"
      :key="item.slug"
      :to="item.to"
      class="content-row"
    >
      <UIcon :name="KIND_ICON[item.kind]" class="size-5 shrink-0 text-muted" />

      <div class="min-w-0 flex-1">
        <span class="font-medium text-highlighted break-words">{{
          item.name
        }}</span>

        <p class="text-xs text-muted mt-1 [overflow-wrap:anywhere]">
          {{ item.note }}
        </p>
      </div>

      <span class="text-xs text-muted shrink-0 capitalize">{{
        t(`content.kinds.${item.kind}`)
      }}</span>

      <UIcon
        name="i-lucide-chevron-right"
        class="size-4 text-dimmed shrink-0"
      />
    </NuxtLink>
  </div>
</template>
