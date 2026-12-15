/**
 * Venda's rich-text document: a ProseMirror/TipTap node tree. Node and mark
 * names follow TipTap's StarterKit, plus `superscript` and `image`.
 * Attribute values are JSON, as entry data is.
 */
import { Predicate, Schema } from 'effect';

export type Json = typeof Schema.Json.Type;

export type RichTextMark = {
  type: string;
  attrs?: Record<string, Json>;
};

export type RichTextNode = {
  type: string;
  attrs?: Record<string, Json>;
  content?: ReadonlyArray<RichTextNode>;
  /** Only on `text` nodes. */
  text?: string;
  marks?: ReadonlyArray<RichTextMark>;
};

export type RichTextDoc = {
  type: 'doc';
  content: ReadonlyArray<RichTextNode>;
};

// Bounds that keep validation and rendering linear and stack-safe.
export const MAX_DEPTH = 48;

export const MAX_NODES = 50_000;

const MarkSchema: Schema.Codec<RichTextMark> = Schema.Struct({
  type: Schema.String,
  attrs: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json))
});

const depthOf = (node: RichTextNode): number =>
  1 + Math.max(0, ...(node.content ?? []).map(depthOf));

const countOf = (node: RichTextNode): number =>
  1 + (node.content ?? []).reduce((sum, child) => sum + countOf(child), 0);

/** A node or mark tree as data; a `text` node carries its string, and no node is the document itself. */
export const NodeSchema: Schema.Codec<RichTextNode> = Schema.Struct({
  type: Schema.String,
  attrs: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
  content: Schema.optionalKey(
    Schema.Array(Schema.suspend((): Schema.Codec<RichTextNode> => NodeSchema))
  ),
  text: Schema.optionalKey(Schema.String),
  marks: Schema.optionalKey(Schema.Array(MarkSchema))
}).check(
  Schema.makeFilter(
    node =>
      node.type !== 'doc' &&
      (node.type !== 'text' || Predicate.isString(node.text)),
    { expected: 'a node that is not the document, with text on text nodes' }
  )
);

const DocSchema: Schema.Codec<RichTextDoc> = Schema.Struct({
  type: Schema.Literal('doc'),
  content: Schema.Array(NodeSchema)
}).check(
  Schema.makeFilter(
    doc =>
      doc.content.every(node => depthOf(node) <= MAX_DEPTH) &&
      doc.content.reduce((sum, node) => sum + countOf(node), 0) <= MAX_NODES,
    { expected: 'at most 48 deep and 50000 nodes' }
  )
);

/** Structural check of an untrusted value; unknown node types are allowed and rendered as their children. */
export const isRichTextDoc: (value: unknown) => value is RichTextDoc =
  Schema.is(DocSchema);

export const emptyDoc = (): RichTextDoc => ({ type: 'doc', content: [] });
