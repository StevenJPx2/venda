// VendaBlocks: a blocks field rendered block by block.
import {
  defineComponent,
  Fragment,
  h,
  type Component,
  type PropType
} from 'vue';
import type { VendaBlock } from '../types';

/**
 * A blocks field, each block in the component given for its type, as
 * `block`. Blocks of a type with no component are skipped.
 */
export default defineComponent({
  name: 'VendaBlocks',
  props: {
    /** A blocks field's value from a published entry. */
    blocks: {
      type: Array as PropType<ReadonlyArray<VendaBlock>>,
      default: () => []
    },
    /** The component for each block type, like `{ hero: HeroBlock }`. */
    components: {
      type: Object as PropType<Readonly<Record<string, Component | string>>>,
      required: true
    }
  },
  setup(props) {
    return () =>
      h(
        Fragment,
        props.blocks.flatMap((block, index) => {
          const component = props.components[block.type];

          return component ? [h(component, { key: index, block })] : [];
        })
      );
  }
});
