import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Sections',
  description: 'Blocks kept once and placed on any page.',
  kind: 'sections',
  fields: {
    title: { type: 'text', required: true },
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
    }
  }
});
