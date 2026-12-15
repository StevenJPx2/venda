<script setup lang="ts">
import { useAdminRegistry, useText } from '@venda/admin';
import type { SiteDocument } from '@venda/contract';
import { computed, ref } from 'vue';
import {
  blankForm,
  generalForm,
  screenDrafts,
  siteRequest,
  type GeneralForm,
  type ScreenDraft
} from './general';
import ScreenDescription from './ScreenDescription.vue';
import { useSiteFile } from './site-file';
import SiteFileScreen from './SiteFileScreen.vue';
import SocialLinks from './SocialLinks.vue';

// The site's own settings, written to content/site.ts: its name, its address,
// what it is about, its logo, links and theme, and the words each screen
// opens with.
const registry = useAdminRegistry();
const { t, or } = useText();
const form = ref<GeneralForm>(blankForm());
const drafts = ref<ScreenDraft[]>([]);

const { admin, save, document, conflict, saved, load, submit } = useSiteFile(
  (site: SiteDocument) => {
    form.value = generalForm(site.settings, site.robots);
    drafts.value = screenDrafts(registry.pages, site.settings);
  }
);

const MODES = computed(() => [
  { label: t('settings.general.mode-system'), value: 'system' },
  { label: t('settings.general.mode-light'), value: 'light' },
  { label: t('settings.general.mode-dark'), value: 'dark' }
]);

// "Saved" appears once the whole admin uses the new settings.
const write = () =>
  submit(
    sha =>
      admin.request(
        admin.api.contentWrite.saveSite(
          siteRequest(sha, form.value, drafts.value)
        )
      ),
    () => admin.refreshSite()
  );
</script>

<template>
  <SiteFileScreen
    :title="or('pages.site.general.title', 'General')"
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
    <form v-if="document.data.value" class="entry-form" @submit.prevent="write">
      <UFormField
        :label="t('settings.general.name')"
        :help="t('settings.general.name-help')"
      >
        <UInput v-model="form.name" maxlength="60" class="w-full" />
      </UFormField>

      <UFormField
        :label="t('settings.general.url')"
        :help="t('settings.general.url-help')"
      >
        <UInput v-model="form.url" type="url" class="w-full" />
      </UFormField>

      <UFormField
        :label="t('settings.general.description')"
        :help="t('settings.general.description-help')"
      >
        <UTextarea
          v-model="form.description"
          maxlength="300"
          autoresize
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('settings.general.logo')"
        :help="t('settings.general.logo-help')"
      >
        <UInput v-model="form.logo" class="w-full" />
      </UFormField>

      <UFormField
        :label="t('settings.general.locales')"
        :help="t('settings.general.locales-help')"
      >
        <UInput
          v-model="form.locales"
          placeholder="en, fr"
          class="w-full font-mono"
        />
      </UFormField>

      <h2 class="mt-6 text-sm font-medium text-highlighted">
        {{ t('settings.general.links') }}
      </h2>

      <SocialLinks v-model="form.social" />

      <h2 class="mt-6 text-sm font-medium text-highlighted">
        {{ t('settings.general.theme') }}
      </h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          :label="t('settings.general.accent')"
          :help="t('settings.general.accent-help')"
        >
          <UInput
            v-model="form.accent"
            placeholder="#6366f1"
            class="w-full font-mono"
          />
        </UFormField>

        <UFormField :label="t('settings.general.mode')">
          <USelect v-model="form.mode" :items="MODES" class="w-full" />
        </UFormField>
      </div>

      <UFormField
        class="mt-6"
        :label="t('settings.general.robots')"
        :help="t('settings.general.robots-help')"
      >
        <UTextarea
          v-model="form.robots"
          autoresize
          placeholder="/drafts"
          class="w-full font-mono"
        />
      </UFormField>

      <h2 class="mt-6 text-sm font-medium text-highlighted">
        {{ t('settings.general.screens') }}
      </h2>

      <ScreenDescription
        v-for="(draft, index) in drafts"
        :key="draft.id"
        v-model="drafts[index]!"
      />
    </form>
  </SiteFileScreen>
</template>
