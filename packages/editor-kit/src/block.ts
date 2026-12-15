// Block tags in the text (`<Callout tone="info">…</Callout>`): the node
// @venda/content reads them into, shown through BlockView.vue.
import type {
  AdminBlock,
  AdminText,
  BlockProps,
  FieldValue
} from '@venda/admin';
import type { Editor } from '@tiptap/vue-3';
import type { RichTextDoc, RichTextNode } from '@venda/richtext';
import { Option, Schema } from 'effect';

const decodeAttrs = Schema.decodeUnknownOption(
  Schema.Struct({
    name: Schema.String,
    props: Schema.Record(Schema.String, Schema.Json)
  })
);

/** A block node's tag name and attributes, whatever the node holds. */
export const blockAttrs = (attrs: {
  readonly name?: FieldValue;
  readonly props?: FieldValue;
}): { name: string; props: BlockProps } =>
  Option.getOrElse(decodeAttrs(attrs), () => ({ name: 'Block', props: {} }));

// ProseMirror reads a node named "block" as the "block" group in content
// expressions, so the editor names it otherwise and renames it at the edges.
export const BLOCK_NODE = 'vendaBlock';

function renamed(node: RichTextNode, from: string, to: string): RichTextNode {
  const next = { ...node, type: node.type === from ? to : node.type };

  if (node.content)
    next.content = node.content.map(child => renamed(child, from, to));

  return next;
}

/** The document as the editor holds it: block tags under the editor's name. */
export const toEditor = (doc: RichTextDoc): RichTextDoc => ({
  type: 'doc',
  content: doc.content.map(node => renamed(node, 'block', BLOCK_NODE))
});

/** The document as files hold it. */
export const fromEditor = (doc: RichTextDoc): RichTextDoc => ({
  type: 'doc',
  content: doc.content.map(node => renamed(node, BLOCK_NODE, 'block'))
});

/** A menu item that inserts an installed block (RichTextEditor's `vendaBlock`). */
export interface BlockItem {
  readonly kind: 'vendaBlock';
  readonly name: string;
  readonly props: BlockProps;
  readonly label: string;
  readonly icon: string;
}

export const blockItems = (
  blocks: ReadonlyArray<AdminBlock>,
  or: AdminText['or']
): BlockItem[] =>
  blocks.map(block => ({
    kind: 'vendaBlock',
    name: block.name,
    props: block.props,
    label: or(`blocks.${block.id}.label`, block.label),
    icon: block.icon
  }));

/** A new block of an installed kind, with one empty paragraph to type in. */
const newBlock = (
  name: string,
  props: Readonly<Record<string, FieldValue>>
) => ({
  type: BLOCK_NODE,
  attrs: { name, props: { ...props } },
  content: [{ type: 'paragraph' }]
});

/** RichTextEditor's handler for `vendaBlock` menu items. */
export const blockHandler = {
  canExecute: () => true,
  execute: (editor: Editor, item: BlockItem) =>
    editor.chain().focus().insertContent(newBlock(item.name, item.props)),
  isActive: () => false
};
