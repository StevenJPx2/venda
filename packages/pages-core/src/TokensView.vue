<script setup lang="ts">
import {
  useAdmin,
  useAdminAction,
  useAdminResource,
  useText
} from '@venda/admin';
import type { ApiToken } from '@venda/contract';
import { onMounted, ref } from 'vue';
import FormFooter from './FormFooter.vue';

const admin = useAdmin();
const { t, locale } = useText();
const tokens = useAdminResource(() => admin.request(admin.api.tokens.list()));
const create = useAdminAction();
const revoke = useAdminAction();

const open = ref(false);
const name = ref('');
const secret = ref('');

const selected = ref<ApiToken | null>(null);
const confirm = ref(false);

onMounted(tokens.reload);

async function make() {
  await create.perform(async () => {
    const created = await admin.request(
      admin.api.tokens.create({ payload: { name: name.value } })
    );

    secret.value = created.secret;
    name.value = '';
    open.value = false;
    await tokens.reload();
  });
}

async function remove() {
  await revoke.perform(async () => {
    if (!selected.value) return;

    await admin.request(
      admin.api.tokens.revoke({ params: { id: selected.value.id } })
    );
    secret.value = '';
    confirm.value = false;
    await tokens.reload();
  });
}
</script>

<template>
  <AdminScreenHeader :title="t('accounts.tokens.title')">
    <UButton
      :label="t('accounts.tokens.create')"
      icon="i-lucide-plus"
      @click="
        create.error.value = '';
        open = true;
      "
    />
  </AdminScreenHeader>

  <AdminSecret
    v-if="secret"
    :value="secret"
    :title="t('accounts.tokens.save-title')"
    :description="t('accounts.tokens.save-description')"
  />

  <AdminFeedback
    :busy="tokens.busy.value"
    :error="tokens.error.value"
    :empty="tokens.data.value?.length === 0"
    :title="t('accounts.tokens.empty-title')"
    :description="t('accounts.tokens.empty-description')"
    @retry="tokens.reload"
  />

  <div class="list-surface">
    <div v-for="token in tokens.data.value" :key="token.id" class="content-row">
      <div class="min-w-0 flex-1">
        <p class="font-medium break-words">{{ token.name }}</p>

        <p class="mt-1 text-xs text-muted tabular-nums">
          {{
            token.lastUsedAt
              ? t('accounts.tokens.last-used', {
                  date: new Date(token.lastUsedAt).toLocaleDateString(locale())
                })
              : t('accounts.tokens.unused')
          }}
        </p>
      </div>

      <UDropdownMenu
        :items="[
          {
            label: t('accounts.tokens.revoke'),
            color: 'error',
            onSelect: () => {
              selected = token;
              revoke.error.value = '';
              confirm = true;
            }
          }
        ]"
      >
        <UButton
          icon="i-lucide-ellipsis"
          :aria-label="t('accounts.actions-for', { name: token.name })"
          color="neutral"
          variant="ghost"
        />
      </UDropdownMenu>
    </div>
  </div>

  <UModal
    v-model:open="open"
    :title="t('accounts.tokens.create-title')"
    :description="t('accounts.tokens.create-description')"
    :dismissible="!create.busy.value"
  >
    <template #body>
      <form id="create-token" class="space-y-5" @submit.prevent="make">
        <UFormField :label="t('accounts.name')" required>
          <UInput
            v-model="name"
            name="name"
            maxlength="120"
            required
            :placeholder="t('accounts.tokens.name-placeholder')"
            class="w-full"
          />
        </UFormField>

        <p v-if="create.error.value" role="alert" class="text-sm text-error">
          {{ create.error.value }}
        </p>
      </form>
    </template>

    <template #footer>
      <FormFooter
        :label="t('accounts.tokens.create')"
        form="create-token"
        :busy="create.busy.value"
        @cancel="open = false"
      />
    </template>
  </UModal>

  <AdminConfirm
    v-model:open="confirm"
    :title="t('accounts.tokens.revoke-title')"
    :description="
      t('accounts.tokens.revoke-description', {
        name: selected?.name ?? t('accounts.tokens.this-token')
      })
    "
    :label="t('accounts.tokens.revoke')"
    :busy="revoke.busy.value"
    :error="revoke.error.value"
    @confirm="remove"
  />
</template>
