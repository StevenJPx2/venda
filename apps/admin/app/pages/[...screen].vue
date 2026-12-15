<script setup lang="ts">
import {
  canOpen,
  pageWords,
  resolvePage,
  useAdmin,
  useText,
  windowTitle
} from '@venda/admin';
import { registry } from '~/utils/plugins';
import { ScreenKey } from '~/utils/screen';

const admin = useAdmin();
const text = useText();
const route = useRoute();
// Words a screen froze at setup (the editor's labels, kept content) are rebuilt
// with it, so changing language remounts the screen in the new language.
const { locale } = useI18n();
const resolved = computed(() => resolvePage(registry.pages, route.path));

provide(
  ScreenKey,
  computed(() => resolved.value?.page)
);
const allowed = computed(
  () => resolved.value && canOpen(resolved.value.page, admin.user.value?.role)
);
const component = computed(() =>
  resolved.value ? defineAsyncComponent(resolved.value.page.load) : undefined
);

useHead({
  title: () =>
    windowTitle(
      admin.site.value,
      resolved.value
        ? pageWords(text, resolved.value.page).title
        : text.t('screen.notFound')
    )
});
</script>

<template>
  <component
    :is="component"
    v-if="allowed"
    :key="route.path + ':' + locale"
    :params="resolved?.params"
  />

  <div v-else class="py-20">
    <h1 class="screen-title">
      {{ resolved ? text.t('screen.noAccess') : text.t('screen.pageNotFound') }}
    </h1>

    <UButton
      to="/content"
      :label="text.t('screen.backToContent')"
      color="neutral"
      variant="outline"
      class="mt-6"
    />
  </div>
</template>
