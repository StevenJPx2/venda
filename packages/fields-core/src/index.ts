import type { AdminPlugin } from '@venda/admin';
import { kitEn, kitFr } from '@venda/editor-kit/messages';
import { en } from './messages/fields-en';
import { fr } from './messages/fields-fr';
import { metaFr } from './messages/fields-meta-fr';

// The default input for every field type a model can declare. Another plugin
// listed after this one replaces the input for the types it serves. Image
// fields choose from the media library, which has its own screen here.
export default {
  id: 'venda.fields',
  messages: { en: { ...kitEn, ...en }, fr: { ...kitFr, ...fr, ...metaFr } },
  pages: [
    {
      id: 'content.media',
      path: 'media',
      title: 'Media',
      section: 'content',
      access: 'signed-in',
      load: () => import('./MediaView.vue'),
      description:
        'Images, PDFs, audio and video, uploaded once and used anywhere.',
      nav: { label: 'Media', icon: 'i-lucide-images' }
    }
  ],
  mediaSources: [
    {
      id: 'venda.media.link',
      label: 'From a link',
      icon: 'i-lucide-link',
      load: () => import('./LinkSource.vue')
    }
  ],
  panels: [
    {
      id: 'venda.unpublish',
      label: 'Unpublish',
      load: () => import('./UnpublishPanel.vue')
    },
    {
      id: 'venda.history',
      label: 'History',
      load: () => import('./HistoryPanel.vue')
    },
    {
      id: 'venda.references',
      label: 'Referenced by',
      load: () => import('./ReferencesPanel.vue')
    }
  ],
  fields: [
    {
      id: 'venda.field.text',
      label: 'Text',
      types: ['text', 'url', 'slug', 'email', 'date'],
      load: () => import('./TextInput.vue')
    },
    {
      id: 'venda.field.image',
      label: 'Image or file',
      types: ['image', 'file'],
      load: () => import('./ImageInput.vue')
    },
    {
      id: 'venda.field.textarea',
      label: 'Text area',
      types: ['textarea'],
      load: () => import('./TextareaInput.vue')
    },
    {
      id: 'venda.field.number',
      label: 'Number',
      types: ['number'],
      load: () => import('./NumberInput.vue')
    },
    {
      id: 'venda.field.toggle',
      label: 'Toggle',
      types: ['boolean'],
      load: () => import('./ToggleInput.vue')
    },
    {
      id: 'venda.field.datetime',
      label: 'Date and time',
      types: ['datetime'],
      load: () => import('./DateTimeInput.vue')
    },
    {
      id: 'venda.field.tags',
      label: 'Tags',
      types: ['tags'],
      load: () => import('./TagsInput.vue')
    },
    {
      id: 'venda.field.select',
      label: 'Select',
      types: ['select'],
      load: () => import('./SelectInput.vue')
    },
    {
      id: 'venda.field.relation',
      label: 'Entry picker',
      types: ['relation'],
      load: () => import('./RelationInput.vue')
    },
    {
      id: 'venda.field.multiselect',
      label: 'Several choices',
      types: ['multiselect'],
      load: () => import('./MultiSelectInput.vue')
    },
    {
      id: 'venda.field.color',
      label: 'Color',
      types: ['color'],
      load: () => import('./ColorInput.vue')
    },
    {
      id: 'venda.field.group',
      label: 'Group',
      types: ['group'],
      load: () => import('./GroupInput.vue')
    },
    {
      id: 'venda.field.list',
      label: 'List',
      types: ['list'],
      load: () => import('./ListInput.vue')
    },
    {
      id: 'venda.field.blocks',
      label: 'Blocks',
      types: ['blocks'],
      load: () => import('./BlocksInput.vue')
    },
    {
      id: 'venda.field.seo',
      label: 'SEO',
      types: ['seo'],
      load: () => import('./SeoInput.vue')
    },
    {
      id: 'venda.field.menu',
      label: 'Menu',
      types: ['menu'],
      load: () => import('./MenuInput.vue')
    },
    {
      id: 'venda.field.json',
      label: 'JSON',
      types: ['json'],
      load: () => import('./JsonInput.vue')
    },
    {
      id: 'venda.field.richtext',
      label: 'Rich text',
      types: ['richtext'],
      load: () => import('./RichTextInput.vue')
    }
  ]
} satisfies AdminPlugin;
