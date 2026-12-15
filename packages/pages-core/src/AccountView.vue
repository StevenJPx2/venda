<script setup lang="ts">
import { useAdmin, useAdminAction, useText } from '@venda/admin';
import { computed, ref } from 'vue';

const admin = useAdmin();
const { t } = useText();
const { busy, error, perform } = useAdminAction();

const current = ref('');
const next = ref('');
const confirm = ref('');
const saved = ref(false);
const role = computed(() =>
  admin.user.value ? t(`accounts.roles.${admin.user.value.role}`) : ''
);

async function save() {
  saved.value = false;

  if (next.value !== confirm.value) {
    error.value = t('accounts.account.mismatch');

    return;
  }

  await perform(async () => {
    await admin.request(
      admin.api.auth.changePassword({
        payload: { current: current.value, next: next.value }
      })
    );
    current.value = '';
    next.value = '';
    confirm.value = '';
    saved.value = true;
  });
}
</script>

<template>
  <AdminScreenHeader :title="t('accounts.account.title')" />

  <div class="max-w-md">
    <dl class="grid grid-cols-[5rem_1fr] gap-x-4 gap-y-3 text-sm mb-10">
      <dt class="text-muted">{{ t('accounts.name') }}</dt>
      <dd class="break-words">{{ admin.user.value?.name }}</dd>
      <dt class="text-muted">{{ t('accounts.email') }}</dt>
      <dd class="break-all">{{ admin.user.value?.email }}</dd>
      <dt class="text-muted">{{ t('accounts.role') }}</dt>
      <dd class="capitalize">{{ role }}</dd>
    </dl>

    <h2 class="font-semibold text-base text-highlighted">
      {{ t('accounts.account.change-password') }}
    </h2>

    <p class="text-sm text-muted mt-2">
      {{ t('accounts.account.change-password-help') }}
    </p>

    <form class="space-y-5 mt-6" @submit.prevent="save">
      <UFormField :label="t('accounts.account.current-password')" required>
        <UInput
          v-model="current"
          type="password"
          name="current"
          autocomplete="current-password"
          required
          class="w-full"
        />
      </UFormField>

      <UFormField
        :label="t('accounts.account.new-password')"
        :help="t('accounts.password-help')"
        required
      >
        <UInput
          v-model="next"
          type="password"
          name="next"
          autocomplete="new-password"
          minlength="10"
          maxlength="200"
          required
          class="w-full"
        />
      </UFormField>

      <UFormField :label="t('accounts.account.confirm-password')" required>
        <UInput
          v-model="confirm"
          type="password"
          name="confirm"
          autocomplete="new-password"
          required
          class="w-full"
        />
      </UFormField>

      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>

      <p v-if="saved" role="status" class="text-sm text-primary">
        {{ t('accounts.account.changed') }}
      </p>

      <UButton
        type="submit"
        :label="t('accounts.account.change-password')"
        :loading="busy"
      />
    </form>
  </div>
</template>
