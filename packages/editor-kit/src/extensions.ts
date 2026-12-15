// What every Venda rich-text editor adds to Nuxt UI's defaults: superscript,
// and the kept nodes that carry anything the editor cannot hold, unchanged
// (@venda/richtext keepUnknown and restoreKept).
import { Mark, Node, VueNodeViewRenderer } from '@tiptap/vue-3';
import type { AdminText } from '@venda/admin';
import { KEPT_BLOCK, KEPT_INLINE } from '@venda/richtext';
import { Option, Schema } from 'effect';
import { BLOCK_NODE } from './block';
import BlockView from './BlockView.vue';

/**
 * `superscript` mark (footnote markers, ordinals). StarterKit has none. It must
 * not name other marks in `excludes`: ProseMirror rejects a schema that
 * references a mark it does not contain, and the editor would fail to start.
 */
const Superscript = Mark.create({
  name: 'superscript',
  parseHTML: () => [{ tag: 'sup' }],
  renderHTML: () => ['sup', 0]
});

// The parts of a kept node its label reads: text, a block tag's name, its type.
const decodeKept = Schema.decodeUnknownOption(
  Schema.Struct({
    type: Schema.String,
    text: Schema.optional(Schema.String),
    attrs: Schema.optional(
      Schema.Struct({ name: Schema.optional(Schema.String) })
    )
  })
);

/**
 * What a kept node shows: text as itself (only its formatting is kept, such as
 * a subscript), else the block tag's name, else the node's type.
 */
const keptLabel = (attribute: KeptAttribute, t: AdminText['t']) =>
  Option.match(decodeKept(attribute), {
    onNone: () => t('kit.kept.content'),
    onSome: kept => kept.text ?? `<${kept.attrs?.name ?? kept.type}>`
  });

// The node attribute ProseMirror stores; decoded above before it is read.
type KeptAttribute = Parameters<typeof decodeKept>[0];

// The kept JSON is an attribute only: never written into the page's HTML, and
// never parsed from pasted HTML, so it cannot be forged by pasting.
const keptAttributes = () => ({
  node: { default: null, rendered: false }
});

const keptBlock = (t: AdminText['t']) =>
  Node.create({
    name: KEPT_BLOCK,
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes: keptAttributes,
    parseHTML: () => [],
    renderHTML: ({ node }) => [
      'div',
      { class: 'venda-kept', title: t('kit.kept.title') },
      keptLabel(node.attrs.node, t)
    ]
  });

const keptInline = (t: AdminText['t']) =>
  Node.create({
    name: KEPT_INLINE,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes: keptAttributes,
    parseHTML: () => [],
    renderHTML: ({ node }) => [
      'span',
      { class: 'venda-kept venda-kept-inline', title: t('kit.kept.title') },
      keptLabel(node.attrs.node, t)
    ]
  });

const Block = Node.create({
  name: BLOCK_NODE,
  group: 'block',
  content: 'block*',
  defining: true,
  draggable: true,
  addAttributes: () => ({
    name: { default: 'Block', rendered: false },
    props: { default: {}, rendered: false }
  }),
  parseHTML: () => [],
  renderHTML: () => ['div', { class: 'venda-block' }, 0],
  addNodeView: () => VueNodeViewRenderer(BlockView)
});

/** The extensions, with kept content labelled in the admin's language. */
export const vendaEditorExtensions = (t: AdminText['t']) => [
  Superscript,
  keptBlock(t),
  keptInline(t),
  Block
];
