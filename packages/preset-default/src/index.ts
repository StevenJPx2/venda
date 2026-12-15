import content from '@venda/views-core';
import form from '@venda/editor-form';
import writer from '@venda/editor-writer';
import fields from '@venda/fields-core';
import accounts from '@venda/pages-core';
import { kitEn, kitFr } from '@venda/editor-kit/messages';

// The editor kit's words, registered once here rather than in every plugin
// that uses its components.
const kit = {
  id: 'venda.editor-kit',
  messages: { en: kitEn, fr: kitFr }
};

export default [content, writer, form, fields, accounts, kit];
