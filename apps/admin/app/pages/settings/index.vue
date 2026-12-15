<script setup lang="ts">
import {
  listed,
  pageWords,
  screenDescription,
  SETTINGS_SCREEN,
  useAdmin,
  useText,
  windowTitle
} from '@venda/admin';
import { registry } from '~/utils/plugins';
import { ScreenKey } from '~/utils/screen';

const admin = useAdmin();
const text = useText();
const title = computed(() => text.t('settings.title'));

provide(
  ScreenKey,
  computed(() => ({
    id: SETTINGS_SCREEN.id,
    title: SETTINGS_SCREEN.title,
    description: text.t('settings.description')
  }))
);

// Every settings section any plugin contributes and this role may open, each
// described in the site's words when site.ts gives them.
const sections = computed(() =>
  listed(registry.pages, 'settings', admin.user.value?.role).map(page => {
    const words = pageWords(text, page);

    return {
      ...page,
      label: words.label,
      note: screenDescription(admin.site.value, page.id, words.description)
    };
  })
);

useHead({ title: () => windowTitle(admin.site.value, title.value) });
</script>

<template>
  <div>
    <AdminScreenHeader />

    <AdminFeedback
      :empty="sections.length === 0"
      :title="text.t('settings.emptyTitle')"
      :description="text.t('settings.emptyDescription')"
    />

    <div class="list-surface">
      <NuxtLink
        v-for="page in sections"
        :key="page.id"
        :to="`/${page.path}`"
        class="content-row"
      >
        <UIcon :name="page.nav?.icon" class="size-5 shrink-0 text-muted" />

        <div class="min-w-0 flex-1">
          <p class="font-medium text-highlighted">{{ page.label }}</p>

          <p v-if="page.note" class="mt-1 text-xs text-muted">
            {{ page.note }}
          </p>
        </div>

        <UIcon
          name="i-lucide-chevron-right"
          class="size-4 shrink-0 text-dimmed"
        />
      </NuxtLink>
    </div>
  </div>
</template>
