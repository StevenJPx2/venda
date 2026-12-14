// Blocks: a blocks field's value is a list of `{ type, ...values }`. Besides
// the types a field declares, every field takes two built in: `section`
// places a sections collection's entry (`sections/footer-cta`), whose blocks
// a public read puts in its place; `entries` is a widget, which a public read
// fills with a collection's latest entries (docs/plans/step-7-site-structure.md).
import type { BlockType } from './model';

/** Block types the model editor offers to add, ready to use. */
export const STANDARD_BLOCKS = {
  hero: {
    label: 'Hero',
    fields: {
      heading: { type: 'text', required: true },
      text: { type: 'textarea' },
      image: { type: 'image' },
      actionLabel: { type: 'text', label: 'Button label' },
      actionUrl: { type: 'url', label: 'Button link' }
    }
  },
  text: {
    label: 'Text',
    fields: {
      heading: { type: 'text' },
      text: { type: 'textarea', required: true }
    }
  },
  image: {
    label: 'Image',
    fields: {
      image: { type: 'image', required: true },
      caption: { type: 'text' }
    }
  },
  gallery: {
    label: 'Gallery',
    fields: {
      images: { type: 'list', of: { type: 'image' }, required: true }
    }
  },
  cta: {
    label: 'Call to action',
    fields: {
      heading: { type: 'text', required: true },
      text: { type: 'textarea' },
      actionLabel: { type: 'text', required: true, label: 'Button label' },
      actionUrl: { type: 'url', required: true, label: 'Button link' }
    }
  },
  quote: {
    label: 'Quote',
    fields: {
      quote: { type: 'textarea', required: true },
      by: { type: 'text', label: 'Said by' }
    }
  }
} satisfies Record<string, BlockType>;

/** A section placed by a blocks field: its collection and slug. */
export function sectionOf(section: string) {
  const [collection, slug] = section.split('/');

  return collection && slug ? { collection, slug } : undefined;
}
