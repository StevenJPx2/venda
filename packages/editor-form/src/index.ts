import type { AdminPlugin } from '@venda/admin';
import { kitEn, kitFr } from '@venda/editor-kit/messages';
import { en } from './messages/form-en';
import { fr } from './messages/form-fr';
import { metaFr } from './messages/form-meta-fr';

// The form editor: what single and records collections open their entries in.
export default {
  id: 'venda.editor-form',
  messages: {
    en: { ...kitEn, ...en },
    fr: { ...kitFr, ...fr, ...metaFr }
  },
  editors: [
    {
      id: 'venda.form',
      label: 'Form',
      kinds: ['single', 'records', 'taxonomy', 'sections'],
      load: () => import('./FormEditor.vue')
    }
  ]
} satisfies AdminPlugin;
