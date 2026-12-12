import type { AdminPlugin } from '@venda/admin';

// The writer: what posts and pages open their entries in.
export default {
  id: 'venda.editor-writer',
  editors: [
    {
      id: 'venda.writer',
      label: 'Writer',
      kinds: ['posts', 'pages'],
      load: () => import('./WriterEditor.vue')
    }
  ],
  blocks: [
    {
      id: 'venda.callout',
      name: 'Callout',
      label: 'Callout',
      icon: 'i-lucide-message-square-warning',
      props: { tone: 'info' },
      load: () => import('./CalloutBlock.vue')
    }
  ],
  panels: [
    {
      id: 'venda.reading-time',
      label: 'Reading time',
      kinds: ['posts', 'pages'],
      load: () => import('./ReadingTime.vue')
    }
  ]
} satisfies AdminPlugin;
