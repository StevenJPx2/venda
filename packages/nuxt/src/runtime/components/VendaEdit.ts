// VendaEdit: marks editable fields on a preview page and links them to
// the admin.
import { defineComponent, h } from 'vue';
import { useRuntimeConfig, useState } from '#imports';
import { adminUrlOf, editUrl, EDITING_KEY } from '../utils';

// While a preview link is open, each marked field gets a dashed outline.
const MARKED = {
  outline: '1px dashed rgb(22 163 74 / 0.7)',
  outlineOffset: '2px',
  cursor: 'pointer'
};

/**
 * Marks part of a page as an entry's field. With a preview link open
 * (`useVendaPreview`), it is outlined, and clicking it opens that field in
 * the admin. Otherwise it renders its content in `as`, and nothing more.
 */
export default defineComponent({
  name: 'VendaEdit',
  props: {
    collection: { type: String, required: true },
    slug: { type: String, required: true },
    /** The field's key, as the collection's config.ts names it. */
    field: { type: String, required: true },
    /** The element to render. */
    as: { type: String, default: 'div' }
  },
  setup(props, { slots }) {
    const editing = useState(EDITING_KEY, () => false);
    const venda = useRuntimeConfig().public.venda;
    const adminUrl = venda?.adminUrl || adminUrlOf(venda?.apiBase ?? '');

    function open(event: MouseEvent) {
      event.preventDefault();
      event.stopPropagation();
      // noopener: the page must not keep a handle to the admin window.
      window.open(
        editUrl(adminUrl, props.collection, props.slug, props.field),
        'venda-admin',
        'noopener'
      );
    }

    return () =>
      editing.value
        ? h(
            props.as,
            {
              'data-venda-field': props.field,
              title: `Edit ${props.field} in Venda`,
              style: MARKED,
              onClickCapture: open
            },
            slots.default?.()
          )
        : h(props.as, slots.default?.());
  }
});
