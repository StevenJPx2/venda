<script setup lang="ts">
// The <html> element says which language the admin is in, and Nuxt UI's own
// words and calendar follow the same choice.
import { en, fr } from '@nuxt/ui/locale';

const head = useLocaleHead();
const { locale } = useI18n();
const uiLocale = computed(() => (locale.value === 'fr' ? fr : en));

useHead(() => ({ htmlAttrs: head.value.htmlAttrs }));
</script>

<template>
  <UApp :locale="uiLocale">
    <Suspense>
      <AdminHost />
    </Suspense>
  </UApp>
</template>
