<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  listed,
  pageWords,
  useAdmin,
  useAdminAction,
  useText,
  type AdminPage
} from '@venda/admin';

const props = defineProps<{ pages: ReadonlyArray<AdminPage> }>();
const admin = useAdmin();
const text = useText();
const { t, locale, locales, setLocale } = useI18n();
const { error, perform } = useAdminAction();
const colorMode = useColorMode();

// Light, dark, or as the system is; @nuxtjs/color-mode keeps the choice in
// this browser.
const MODES = [
  { preference: 'system', label: 'account.system', icon: 'i-lucide-monitor' },
  { preference: 'light', label: 'account.light', icon: 'i-lucide-sun' },
  { preference: 'dark', label: 'account.dark', icon: 'i-lucide-moon' }
] as const;

const name = computed(
  () => admin.user.value?.name || admin.user.value?.email || ''
);
const role = computed(() =>
  admin.user.value ? t(`account.roles.${admin.user.value.role}`) : ''
);

const appearance = computed<DropdownMenuItem>(() => ({
  label: t('account.appearance'),
  icon: 'i-lucide-sun-moon',
  children: MODES.map(mode => ({
    label: t(mode.label),
    icon: mode.icon,
    type: 'checkbox' as const,
    checked: colorMode.preference === mode.preference,
    onSelect(event: Event) {
      event.preventDefault();
      colorMode.preference = mode.preference;
    }
  }))
}));

// The admin's language, kept in a cookie; the browser's until one is picked.
const language = computed<DropdownMenuItem>(() => ({
  label: t('account.language'),
  icon: 'i-lucide-languages',
  children: locales.value.map(each => ({
    label: each.name ?? each.code,
    type: 'checkbox' as const,
    checked: locale.value === each.code,
    onSelect(event: Event) {
      event.preventDefault();
      void setLocale(each.code);
    }
  }))
}));

// Who you are stays collapsed into one button; your account and signing out
// open from it, upwards, since it sits at the foot of the navigation.
const items = computed<DropdownMenuItem[][]>(() => [
  listed(props.pages, 'account', admin.user.value?.role).flatMap(page =>
    page.nav
      ? [
          {
            label: pageWords(text, page).label,
            icon: page.nav.icon,
            to: `/${page.path}`
          }
        ]
      : []
  ),
  [appearance.value, language.value],
  [{ label: t('account.signOut'), icon: 'i-lucide-log-out', onSelect: signOut }]
]);

async function signOut() {
  await perform(async () => {
    await admin.request(admin.api.auth.signOut());
    admin.user.value = null;
    await navigateTo('/');
  });
}
</script>

<template>
  <div class="admin-identity">
    <UDropdownMenu
      :items="items"
      :content="{ side: 'top', align: 'start' }"
      :ui="{ content: 'w-(--reka-dropdown-menu-trigger-width)' }"
    >
      <button type="button" class="account-button">
        <!-- Decorative: the name beside it already says who this is. -->
        <UAvatar :alt="name" size="sm" aria-hidden="true" />

        <span class="min-w-0 flex-1 text-left">
          <span class="block truncate text-sm font-medium text-highlighted">{{
            name
          }}</span>

          <span class="block truncate text-xs text-muted">{{ role }}</span>
        </span>

        <UIcon
          name="i-lucide-chevrons-up-down"
          class="size-4 shrink-0 text-dimmed"
        />
      </button>
    </UDropdownMenu>

    <p v-if="error" role="alert" class="mt-2 px-2 text-xs text-error">
      {{ error }}
    </p>
  </div>
</template>
