<script setup lang="ts">
import {
  useAdmin,
  useAdminAction,
  useText,
  type EntryEdit
} from '@venda/admin';
import {
  EntryRef,
  type CollectionSummary,
  type EntryRevision,
  type EntryVersion
} from '@venda/contract';
import { Schema } from 'effect';
import { computed, shallowRef, watch } from 'vue';
import HistoryList from './HistoryList.vue';
import VersionChanges from './VersionChanges.vue';
import { fieldChanges } from './history';

// The versions of the entry's file. Picking one shows the fields it had that
// differ from the copy; Restore puts its values into the copy, to publish
// when ready.
const props = defineProps<{
  collection: CollectionSummary;
  edit: EntryEdit;
}>();
const admin = useAdmin();
const { t } = useText();
const loadAction = useAdminAction();
const pickAction = useAdminAction();
const revisions = shallowRef<ReadonlyArray<EntryRevision>>([]);
const version = shallowRef<EntryVersion>();
const open = shallowRef(false);
const decodeRef = Schema.decodeUnknownSync(EntryRef);
const params = () =>
  decodeRef({ collection: props.collection.slug, slug: props.edit.slug });

const load = () =>
  loadAction.perform(async () => {
    revisions.value = await admin.request(
      admin.api.contentWrite.history({ params: params(), query: {} })
    );
  });

watch(open, shown => {
  if (shown) void load();
});

const pick = (revision: EntryRevision) =>
  pickAction.perform(async () => {
    version.value = await admin.request(
      admin.api.contentWrite.version({
        params: params(),
        query: { id: revision.id }
      })
    );
  });

const empty = computed(
  () => !loadAction.busy.value && revisions.value.length === 0
);

const changes = computed(() =>
  version.value
    ? fieldChanges(props.collection.fields, version.value.data, props.edit.data)
    : []
);

function restore(then: EntryVersion) {
  for (const change of changes.value)
    props.edit.set(change.key, then.data[change.key] ?? null);

  props.edit.setPublishedAt(then.publishedAt);
  props.edit.setUnpublishAt?.(then.unpublishAt);
  version.value = undefined;
}
</script>

<template>
  <UButton
    v-if="!open"
    :label="t('fields.history.show')"
    icon="i-lucide-history"
    color="neutral"
    variant="outline"
    size="sm"
    @click="open = true"
  />

  <div v-else class="grid gap-2 text-sm">
    <p v-if="loadAction.error.value" role="alert" class="text-error">
      {{ loadAction.error.value }}
    </p>

    <p v-else-if="empty" class="text-muted">
      {{ t('fields.history.empty') }}
    </p>

    <HistoryList
      :revisions="revisions"
      :picked="version?.id"
      :busy="pickAction.busy.value"
      @pick="pick"
    />

    <p v-if="pickAction.error.value" role="alert" class="text-error">
      {{ pickAction.error.value }}
    </p>

    <VersionChanges
      v-if="version"
      :changes="changes"
      :readonly="edit.readonly"
      @restore="restore(version)"
    />
  </div>
</template>
