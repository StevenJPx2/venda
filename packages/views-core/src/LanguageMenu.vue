<script setup lang="ts">
import {
  useAdmin,
  useAdminAction,
  useText,
  type FieldValue
} from '@venda/admin';
import { translationOf, translationSlug } from '@venda/content';
import { computed, shallowRef } from 'vue';
import { entryPath } from './entries';

// The entry's languages, when site.ts lists more than one. Each opens its
// translation, `<slug>.<locale>`; one not written yet starts as a copy of this
// entry, to translate and publish on its own.
const props = defineProps<{
  collection: string;
  slug: string;
  data: Readonly<Record<string, FieldValue>>;
  flush: () => Promise<void>;
}>();
const admin = useAdmin();
const { t } = useText();
const action = useAdminAction();
const written = shallowRef(new Set<string>());

const locales = computed(() => admin.site.value?.locales ?? []);
const base = computed(() => translationOf(props.slug)?.base ?? props.slug);
const current = computed(
  () => translationOf(props.slug)?.locale ?? locales.value[0] ?? ''
);

const slugIn = (locale: string) =>
  locale === locales.value[0]
    ? base.value
    : translationSlug(base.value, locale);

/** Whether the entry has a translation into `locale`, published or not. */
const hasTranslation = (locale: string) =>
  admin
    .request(
      admin.api.adminContent.entry({
        params: { collection: props.collection, slug: slugIn(locale) }
      })
    )
    .then(
      () => [locale],
      () => []
    );

async function check(open: boolean) {
  if (!open) return;

  const found = await Promise.all(locales.value.slice(1).map(hasTranslation));

  written.value = new Set(found.flat());
}

const go = (locale: string) =>
  action.perform(async () => {
    await props.flush();

    const slug = slugIn(locale);

    if (locale !== locales.value[0] && !written.value.has(locale))
      await admin.request(
        admin.api.contentWrite.create({
          params: { collection: props.collection },
          payload: { slug, data: { ...props.data } }
        })
      );

    await admin.navigate(entryPath(props.collection, slug));
  });

const labelOf = (locale: string, index: number) => {
  if (index === 0) return t('content.language.default', { locale });

  return written.value.has(locale)
    ? locale
    : t('content.language.translate', { locale });
};

const items = computed(() =>
  locales.value.map((locale, index) => ({
    label: labelOf(locale, index),
    icon: locale === current.value ? 'i-lucide-check' : 'i-lucide-languages',
    disabled: locale === current.value,
    onSelect: () => void go(locale)
  }))
);
</script>

<template>
  <UDropdownMenu v-if="locales.length > 1" :items="items" @update:open="check">
    <UButton
      :label="current.toUpperCase()"
      icon="i-lucide-languages"
      color="neutral"
      variant="ghost"
      :loading="action.busy.value"
      :title="action.error.value || t('content.language.label')"
      :aria-label="t('content.language.label')"
    />
  </UDropdownMenu>
</template>
