<script setup lang="ts">
import { useAdmin, useAdminAction, useText } from '@venda/admin';
import { EntryRef } from '@venda/contract';
import { Schema } from 'effect';
import { previewAddress } from './preview';

// Opens the entry's saved edits on the site, in a new tab. What is typed is
// saved first; the link works for an hour.
const props = defineProps<{
  collection: string;
  slug: string;
  previewUrl: string;
  flush: () => Promise<void>;
}>();
const admin = useAdmin();
const { t } = useText();
const action = useAdminAction();

const open = () =>
  action.perform(async () => {
    // Opened now, while the click still counts, so no popup blocker stops it.
    const tab = window.open('', '_blank');

    try {
      await props.flush();

      const { token } = await admin.request(
        admin.api.contentWrite.preview({
          params: Schema.decodeUnknownSync(EntryRef)({
            collection: props.collection,
            slug: props.slug
          })
        })
      );

      if (tab)
        tab.location.href = previewAddress(props.previewUrl, props.slug, token);
    } catch (cause) {
      tab?.close();

      throw cause;
    }
  });
</script>

<template>
  <UButton
    :label="t('content.preview')"
    color="neutral"
    variant="ghost"
    icon="i-lucide-external-link"
    :loading="action.busy.value"
    :title="action.error.value || undefined"
    @click="open"
  />
</template>
