<script setup lang="ts">
import {
  useAdmin,
  useAdminAction,
  useAdminResource,
  useText
} from '@venda/admin';
import type { Invitation, Role } from '@venda/contract';
import { computed, onMounted, ref } from 'vue';
import FormFooter from './FormFooter.vue';

const admin = useAdmin();
const { t, locale } = useText();
const invitations = useAdminResource(() =>
  admin.request(admin.api.invitations.list())
);
const create = useAdminAction();
const revoke = useAdminAction();

const open = ref(false);
const email = ref('');
const role = ref<Role>('author');
const link = ref('');

const selected = ref<Invitation | null>(null);
const confirm = ref(false);

const roles = computed(() =>
  (['administrator', 'editor', 'author', 'contributor'] as const).map(
    value => ({ label: t(`accounts.roles.${value}`), value })
  )
);

onMounted(invitations.reload);

async function invite() {
  await create.perform(async () => {
    const created = await admin.request(
      admin.api.invitations.create({
        payload: { email: email.value, role: role.value }
      })
    );

    link.value = new URL(
      `/admin/join/${encodeURIComponent(created.token)}`,
      window.location.origin
    ).href;
    open.value = false;
    email.value = '';
    await invitations.reload();
  });
}

async function remove() {
  await revoke.perform(async () => {
    if (!selected.value) return;

    await admin.request(
      admin.api.invitations.revoke({ params: { id: selected.value.id } })
    );
    confirm.value = false;
    await invitations.reload();
  });
}
</script>

<template>
  <AdminScreenHeader :title="t('accounts.invitations.title')">
    <UButton
      :label="t('accounts.invite-someone')"
      icon="i-lucide-plus"
      @click="
        create.error.value = '';
        open = true;
      "
    />
  </AdminScreenHeader>

  <AdminSecret
    v-if="link"
    :value="link"
    :title="t('accounts.invitations.ready-title')"
    :description="t('accounts.invitations.ready-description')"
  />

  <AdminFeedback
    :busy="invitations.busy.value"
    :error="invitations.error.value"
    :empty="invitations.data.value?.length === 0"
    :title="t('accounts.invitations.empty-title')"
    :description="t('accounts.invitations.empty-description')"
    @retry="invitations.reload"
  />

  <div class="list-surface">
    <div
      v-for="invitation in invitations.data.value"
      :key="invitation.id"
      class="content-row"
    >
      <div class="min-w-0 flex-1">
        <p class="font-medium break-all">{{ invitation.email }}</p>

        <p class="mt-1 text-xs text-muted tabular-nums">
          {{
            t('accounts.invitations.expires', {
              date: new Date(invitation.expiresAt).toLocaleDateString(locale())
            })
          }}
        </p>
      </div>

      <span class="text-xs text-muted capitalize">{{
        t(`accounts.roles.${invitation.role}`)
      }}</span>

      <UDropdownMenu
        :items="[
          {
            label: t('accounts.invitations.revoke'),
            color: 'error',
            onSelect: () => {
              selected = invitation;
              revoke.error.value = '';
              confirm = true;
            }
          }
        ]"
      >
        <UButton
          icon="i-lucide-ellipsis"
          :aria-label="t('accounts.actions-for', { name: invitation.email })"
          color="neutral"
          variant="ghost"
        />
      </UDropdownMenu>
    </div>
  </div>

  <UModal
    v-model:open="open"
    :title="t('accounts.invite-someone')"
    :description="t('accounts.invitations.invite-description')"
    :dismissible="!create.busy.value"
  >
    <template #body>
      <form id="invite-person" class="space-y-5" @submit.prevent="invite">
        <UFormField :label="t('accounts.email')" required>
          <UInput
            v-model="email"
            type="email"
            name="email"
            autocomplete="email"
            required
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t('accounts.role')">
          <USelect
            v-model="role"
            :aria-label="t('accounts.role')"
            :items="roles"
            class="w-full"
          />
        </UFormField>

        <p class="text-xs text-muted">
          {{ t('accounts.invitations.roles-help') }}
        </p>

        <p v-if="create.error.value" role="alert" class="text-sm text-error">
          {{ create.error.value }}
        </p>
      </form>
    </template>

    <template #footer>
      <FormFooter
        :label="t('accounts.invitations.create')"
        form="invite-person"
        :busy="create.busy.value"
        @cancel="open = false"
      />
    </template>
  </UModal>

  <AdminConfirm
    v-model:open="confirm"
    :title="t('accounts.invitations.revoke-title')"
    :description="
      t('accounts.invitations.revoke-description', {
        email: selected?.email ?? t('accounts.invitations.this-person')
      })
    "
    :label="t('accounts.invitations.revoke')"
    :busy="revoke.busy.value"
    :error="revoke.error.value"
    @confirm="remove"
  />
</template>
