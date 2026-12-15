import type { AdminPlugin } from '@venda/admin';
import { formMetaFr } from './messages/form-meta-fr';

// The form editor: what single and records collections open their entries in.
export default {
  id: 'venda.editor-form',
  messages: { fr: formMetaFr },
  editors: [
    {
      id: 'venda.form',
      label: 'Form',
      kinds: ['single', 'records', 'taxonomy', 'sections'],
      load: () => import('./FormEditor.vue')
    }
  ]
} satisfies AdminPlugin;
