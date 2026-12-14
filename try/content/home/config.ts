import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Home',
  description: 'The front page: one entry, edited as a form.',
  kind: 'single',
  path: '/',
  titleField: 'headline',
  fields: {
    headline: { type: 'text', required: true, max: 80 },
    intro: { type: 'textarea', label: 'Introduction', max: 280 },
    showLatest: { type: 'boolean', label: 'Show the latest posts' },
    topics: { type: 'tags' },
    blocks: {
      type: 'blocks',
      blocks: {
        hero: {
          label: 'Hero',
          fields: {
            heading: { type: 'text', required: true },
            text: { type: 'textarea' },
            image: { type: 'image' }
          }
        },
        cta: {
          label: 'Call to action',
          fields: {
            heading: { type: 'text', required: true },
            actionLabel: { type: 'text', required: true, label: 'Button label' },
            actionUrl: { type: 'url', required: true, label: 'Button link' }
          }
        }
      }
    },
    body: { type: 'richtext' }
  }
});
