// VendaImage: a media library image at the size the screen shows.
// VendaImage: a media library image at the size the screen shows.
import { mediaSrcset, RESPONSIVE_WIDTHS } from '@venda/richtext';
import { computed, defineComponent, h, type PropType } from 'vue';

/**
 * An image from the Venda media library, sized for the screen: the browser
 * picks the smallest width that fills `sizes`. Other addresses render as a
 * plain `<img>`.
 */
export default defineComponent({
  name: 'VendaImage',
  props: {
    /** The file's address, e.g. an image field's value. */
    src: { type: String, required: true },
    alt: { type: String, default: '' },
    /** How wide the image shows, as `<img sizes>` takes it. */
    sizes: { type: String, default: '100vw' },
    widths: {
      type: Array as PropType<ReadonlyArray<number>>,
      default: () => RESPONSIVE_WIDTHS
    },
    width: { type: Number, default: undefined },
    height: { type: Number, default: undefined }
  },
  setup(props) {
    const srcset = computed(() => mediaSrcset(props.src, props.widths));

    return () =>
      h('img', {
        src: props.src,
        srcset: srcset.value,
        sizes: srcset.value ? props.sizes : undefined,
        alt: props.alt,
        width: props.width,
        height: props.height,
        loading: 'lazy',
        decoding: 'async'
      });
  }
});
