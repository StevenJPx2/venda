<script setup lang="ts">
import { useAdminRegistry } from '@venda/admin';
import type { SiteDocument } from '@venda/contract';
import { ref } from 'vue';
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
const form = ref<GeneralForm>(blankForm());
const drafts = ref<ScreenDraft[]>([]);

const { admin, save, document, conflict, saved, load, submit } = useSiteFile(
  (site: SiteDocument) => {
    form.value = generalForm(site.settings, site.robots);
    drafts.value = screenDrafts(registry.pages, site.settings);
  }
);

const MODES = [
  { label: 'Light or dark, as the visitor prefers', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' }
];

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
    title="General"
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
        label="Site name"
        help="Shown in the sidebar and window titles."
      >
        <UInput v-model="form.name" maxlength="60" class="w-full" />
      </UFormField>

      <UFormField
        label="Address"
        help="Where the site lives, like https://example.com."
      >
        <UInput v-model="form.url" type="url" class="w-full" />
      </UFormField>

      <UFormField
        label="Description"
        help="What the site is about, for its pages and search results."
      >
        <UTextarea
          v-model="form.description"
          maxlength="300"
          autoresize
          class="w-full"
        />
      </UFormField>

      <UFormField
        label="Logo"
        help="An address from the media library, like /api/media/…/logo.svg."
      >
        <UInput v-model="form.logo" class="w-full" />
      </UFormField>

      <UFormField
        label="Languages"
        help="Locale codes, like en, fr. The first is the default; each entry gets a language menu. Blank for one language."
      >
        <UInput
          v-model="form.locales"
          placeholder="en, fr"
          class="w-full font-mono"
        />
      </UFormField>

      <h2 class="mt-6 text-sm font-medium text-highlighted">Links</h2>

      <SocialLinks v-model="form.social" />

      <h2 class="mt-6 text-sm font-medium text-highlighted">Theme</h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Accent color" help="A hex color, like #6366f1.">
          <UInput
            v-model="form.accent"
            placeholder="#6366f1"
            class="w-full font-mono"
          />
        </UFormField>

        <UFormField label="Light or dark">
          <USelect v-model="form.mode" :items="MODES" class="w-full" />
        </UFormField>
      </div>

      <UFormField
        class="mt-6"
        label="Hidden from search engines"
        help="Paths robots.txt asks search engines not to visit, one per line, like /drafts."
      >
        <UTextarea
          v-model="form.robots"
          autoresize
          placeholder="/drafts"
          class="w-full font-mono"
        />
      </UFormField>

      <h2 class="mt-6 text-sm font-medium text-highlighted">
        Screen descriptions
      </h2>

      <ScreenDescription
        v-for="(draft, index) in drafts"
        :key="draft.id"
        v-model="drafts[index]!"
      />
    </form>
  </SiteFileScreen>
</template>
