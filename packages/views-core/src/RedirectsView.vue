<script setup lang="ts">
import { useText } from '@venda/admin';
import {
  matchRedirect,
  Redirect,
  REDIRECT_STATUSES,
  type SiteDocument
} from '@venda/contract';
import { computed, ref, shallowRef } from 'vue';
import { useSiteFile } from './site-file';
import SiteFileScreen from './SiteFileScreen.vue';

// Redirects, kept in content/site.ts: an old path and where it went. A path
// ending in /* takes every path under it. A path typed in the box below shows
// where the site would send it.
type Status = (typeof REDIRECT_STATUSES)[number];

interface Row {
  from: string;
  to: string;
  status: Status;
}

const { t, or } = useText();
const rows = ref<Row[]>([]);
const probe = shallowRef('');

const { admin, save, document, conflict, saved, load, submit } = useSiteFile(
  (site: SiteDocument) => {
    rows.value = site.redirects.map(({ from, to, status }) => ({
      from,
      to,
      status
    }));
  }
);

const STATUS_ITEMS = computed(() =>
  REDIRECT_STATUSES.map(value => ({
    label: t(`settings.redirects.status-${value}`),
    value
  }))
);

const statusOf = (value: string | number) =>
  REDIRECT_STATUSES.find(each => each === Number(value)) ?? 301;

const filled = () =>
  rows.value.flatMap(row =>
    row.from.trim() && row.to.trim()
      ? [{ from: row.from.trim(), to: row.to.trim(), status: row.status }]
      : []
  );

const sent = computed(() => {
  const path = probe.value.trim();
  const found = path
    ? matchRedirect(
        filled().map(each => new Redirect(each)),
        path
      )
    : undefined;

  if (!path) return '';

  return found
    ? t('settings.redirects.sent', {
        status: String(found.status),
        to: found.to
      })
    : t('settings.redirects.not-sent');
});

const write = () =>
  submit(sha =>
    admin.request(
      admin.api.contentWrite.saveSite({
        payload: { baseSha: sha, redirects: filled() }
      })
    )
  );
</script>

<template>
  <SiteFileScreen
    :title="or('pages.site.redirects.title', 'Redirects')"
    :document="document.data.value"
    :busy="document.busy.value"
    :error="document.error.value"
    :saving="save.busy.value"
    :save-error="save.error.value"
    :saved="saved"
    :conflict="conflict"
    @save="write"
    @reload="load"
  >
    <form class="grid max-w-4xl gap-2" @submit.prevent="write">
      <p v-if="rows.length === 0" class="text-sm text-muted">
        {{ t('settings.redirects.empty') }}
      </p>

      <div
        v-for="(row, index) in rows"
        :key="index"
        class="flex items-center gap-2"
      >
        <UInput
          v-model="row.from"
          :placeholder="t('settings.redirects.from-placeholder')"
          :aria-label="t('settings.redirects.from')"
          class="min-w-0 flex-1 font-mono"
        />

        <UIcon name="i-lucide-arrow-right" class="shrink-0 text-muted" />

        <UInput
          v-model="row.to"
          :placeholder="t('settings.redirects.to-placeholder')"
          :aria-label="t('settings.redirects.to')"
          class="min-w-0 flex-1 font-mono"
        />

        <USelect
          :model-value="row.status"
          :items="STATUS_ITEMS"
          :aria-label="t('settings.redirects.status')"
          class="w-56 shrink-0"
          @update:model-value="
            (value: string | number) => (row.status = statusOf(value))
          "
        />

        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          :aria-label="
            t('settings.redirects.remove', {
              from: row.from || t('settings.redirects.here')
            })
          "
          @click="rows.splice(index, 1)"
        />
      </div>

      <UButton
        :label="t('settings.redirects.add')"
        icon="i-lucide-plus"
        size="sm"
        color="neutral"
        variant="outline"
        class="w-fit"
        @click="rows.push({ from: '', to: '', status: 301 })"
      />

      <UFormField
        class="mt-6"
        :label="t('settings.redirects.probe')"
        :help="t('settings.redirects.probe-help')"
      >
        <div class="flex items-center gap-3">
          <UInput
            v-model="probe"
            placeholder="/blog/hello"
            class="w-72 font-mono"
          />

          <span class="text-sm text-muted" role="status">{{ sent }}</span>
        </div>
      </UFormField>
    </form>
  </SiteFileScreen>
</template>
