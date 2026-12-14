import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Authors',
  description: 'The people who write here, credited on their posts.',
  kind: 'records',
  titleField: 'name',
  fields: {
    name: { type: 'text', required: true },
    role: { type: 'text' },
    website: { type: 'url' },
    staff: { type: 'boolean', label: 'On staff' },
    bio: { type: 'textarea', max: 300 },
    email: { type: 'email' },
    color: { type: 'color', help: 'The accent on their author page.' },
    beats: {
      type: 'multiselect',
      options: ['Product', 'Engineering', 'Design', 'Community']
    },
    links: {
      type: 'list',
      label: 'Elsewhere',
      of: {
        type: 'group',
        fields: {
          label: { type: 'text', required: true },
          url: { type: 'url', required: true }
        }
      }
    }
  }
});
