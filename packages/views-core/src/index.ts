import type { AdminPlugin } from '@venda/admin';
import { collectionLinks } from './collections';
import { duplicate } from './duplicate';
import { entriesEn } from './messages/entries-en';
import { entriesFr } from './messages/entries-fr';
import { entriesMetaFr } from './messages/entries-meta-fr';
import { settingsMetaFr } from './messages/settings-meta-fr';
import { settingsEn } from './messages/settings-en';
import { settingsFr } from './messages/settings-fr';

// The content screens, and the default view and editor for each kind of
// collection. Another plugin listed after this one replaces a default for the
// kinds it serves; a collection's config.ts may name any installed one.
export default {
  id: 'venda.content',
  pages: [
    {
      id: 'content.index',
      path: 'content',
      title: 'Content',
      section: 'content',
      access: 'signed-in',
      load: () => import('./ContentView.vue'),
      description: 'Writing, pages and structured content.',
      nav: { label: 'Content', icon: 'i-lucide-files', items: collectionLinks }
    },
    {
      id: 'content.collection',
      path: 'content/:collection',
      title: 'Content',
      section: 'content',
      access: 'signed-in',
      load: () => import('./CollectionScreen.vue')
    },
    {
      id: 'content.entry',
      path: 'content/:collection/:slug',
      title: 'Entry',
      section: 'content',
      access: 'signed-in',
      load: () => import('./EntryScreen.vue')
    },
    {
      id: 'content.search',
      path: 'search',
      title: 'Search',
      section: 'content',
      access: 'signed-in',
      load: () => import('./SearchView.vue'),
      description: 'Entries in every collection, by their words or slug.',
      nav: { label: 'Search', icon: 'i-lucide-search' }
    },
    {
      id: 'content.comments',
      path: 'comments',
      title: 'Comments',
      section: 'content',
      access: 'signed-in',
      load: () => import('./CommentsView.vue'),
      description:
        "Readers' comments, each waiting for an administrator or editor to approve it.",
      nav: { label: 'Comments', icon: 'i-lucide-message-square' }
    },
    {
      id: 'content.trash',
      path: 'trash',
      title: 'Trash',
      section: 'content',
      access: 'signed-in',
      load: () => import('./TrashView.vue'),
      description:
        'Removed entries, with their saved edits and ownership kept.',
      nav: { label: 'Trash', icon: 'i-lucide-trash-2' }
    },
    {
      id: 'site.general',
      path: 'settings/general',
      title: 'General',
      section: 'settings',
      access: 'administrator',
      load: () => import('./GeneralView.vue'),
      description:
        "The site's name, address, description, logo, links and theme, and the words each screen opens with.",
      nav: { label: 'General', icon: 'i-lucide-sliders-horizontal' }
    },
    {
      id: 'site.redirects',
      path: 'settings/redirects',
      title: 'Redirects',
      section: 'settings',
      access: 'administrator',
      load: () => import('./RedirectsView.vue'),
      description:
        'Old paths and where they went, kept in site.ts. A path ending in /* takes every path under it.',
      nav: { label: 'Redirects', icon: 'i-lucide-signpost' }
    },
    {
      id: 'site.collections',
      path: 'settings/collections',
      title: 'Collections',
      section: 'settings',
      access: 'administrator',
      load: () => import('./CollectionsView.vue'),
      description: 'Each collection and its fields, as its config.ts declares.',
      nav: { label: 'Collections', icon: 'i-lucide-boxes' }
    },
    {
      id: 'site.model',
      path: 'settings/collections/:collection',
      title: 'Collection',
      section: 'settings',
      access: 'administrator',
      load: () => import('./ModelView.vue')
    },
    {
      id: 'content.problems',
      path: 'settings/content-problems',
      title: 'Content problems',
      section: 'settings',
      access: 'administrator',
      load: () => import('./ProblemsView.vue'),
      description:
        'Files that do not fit their model. Fix them in the admin or with `venda push`.',
      nav: { label: 'Content problems', icon: 'i-lucide-file-warning' }
    }
  ],
  actions: [duplicate],
  views: [
    {
      id: 'venda.list',
      label: 'List',
      kinds: ['posts', 'pages'],
      load: () => import('./views/ListView.vue')
    },
    {
      id: 'venda.table',
      label: 'Table',
      kinds: ['records', 'taxonomy', 'sections'],
      load: () => import('./views/TableView.vue')
    },
    {
      id: 'venda.single',
      label: 'Single entry',
      kinds: ['single'],
      load: () => import('./views/SingleView.vue')
    }
  ],
  messages: {
    en: { ...entriesEn, ...settingsEn },
    fr: { ...entriesFr, ...settingsFr, ...entriesMetaFr, ...settingsMetaFr }
  }
} satisfies AdminPlugin;
