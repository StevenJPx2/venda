import type { AdminPlugin } from '@venda/admin';
import { accountsEn } from './messages/accounts-en';
import { accountsFr } from './messages/accounts-fr';
import { accountsMetaFr } from './messages/accounts-meta-fr';

export default {
  id: 'venda.accounts',
  messages: { en: accountsEn, fr: { ...accountsFr, ...accountsMetaFr } },
  pages: [
    {
      id: 'accounts.people',
      path: 'settings/people',
      title: 'People',
      section: 'settings',
      access: 'administrator',
      load: () => import('./PeopleView.vue'),
      description: 'Who can sign in, their roles, and who is disabled.',
      nav: { label: 'People', icon: 'i-lucide-users' }
    },
    {
      id: 'accounts.invitations',
      path: 'settings/invitations',
      title: 'Invitations',
      section: 'settings',
      access: 'administrator',
      load: () => import('./InvitationsView.vue'),
      description:
        'Invite someone with a private link. Links expire after seven days and can be used once.',
      nav: { label: 'Invitations', icon: 'i-lucide-mail' }
    },
    {
      id: 'accounts.tokens',
      path: 'settings/tokens',
      title: 'API tokens',
      section: 'settings',
      access: 'signed-in',
      load: () => import('./TokensView.vue'),
      description:
        'Private credentials for scripts and CI. Each token has your permissions; keep it out of source code.',
      nav: { label: 'API tokens', icon: 'i-lucide-key-round' }
    },
    {
      id: 'accounts.profile',
      path: 'account',
      title: 'Your account',
      section: 'account',
      access: 'signed-in',
      load: () => import('./AccountView.vue'),
      description: 'Your identity and sign-in details.',
      nav: { label: 'Your account', icon: 'i-lucide-circle-user' }
    },
    {
      id: 'accounts.join',
      path: 'join/:token',
      title: 'Join',
      section: 'public',
      access: 'public',
      load: () => import('./JoinView.vue')
    }
  ]
} satisfies AdminPlugin;
