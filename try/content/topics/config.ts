import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Topics',
  description: 'What journal posts are about. Topics can sit inside others.',
  kind: 'taxonomy',
  path: '/topics/:slug',
  fields: {
    title: { type: 'text', required: true, label: 'Name' },
    parent: { type: 'relation', to: 'topics', label: 'Inside' },
    description: { type: 'textarea' }
  }
});
