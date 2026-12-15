// Rich-text documents of every node and mark the Markdown writer knows, with
// text full of the characters Markdown gives meaning to.
import type { RichTextMark, RichTextNode } from '@venda/richtext';
import { matching, maybe, oneOf } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';

const int = (minimum: number, maximum: number) =>
  Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum, maximum })));

// Runs start and end with a character other than a space, since Markdown
// cannot spell a marked run of spaces. Backslashes and backticks are left to
// `plainText`: next to a mark they still change the words (known limits).
const SYMBOLS = 'a-zA-Z0-9*_[\\]<>{}#|!~^&().:+=\\-';
const words = matching(
  new RegExp(`^[${SYMBOLS}](?:[${SYMBOLS} ]{0,12}[${SYMBOLS}])?$`)
);

/** Unmarked text with every character Markdown escapes. */
export const plainText = matching(
  /^[a-zA-Z0-9*_`[\]<>{}#|\\!~^&().:+=-](?:[a-zA-Z0-9 *_`[\]<>{}#|\\!~^&().:+=-]{0,38}[a-zA-Z0-9*_`[\]<>{}#|\\!~^&().:+=-])?$/
);

const url = matching(
  /^(?:https?:\/\/[a-z]{1,8}\.com|\/media)(?:\/[a-z0-9_()-]{0,8}){0,2}$/
);

const mark: Arbitrary.Arbitrary<RichTextMark> = Arbitrary.flatMap(
  oneOf([
    'bold',
    'italic',
    'strike',
    'code',
    'link',
    'superscript',
    'subscript',
    'underline'
  ]),
  (type): Arbitrary.Arbitrary<RichTextMark> =>
    type === 'link'
      ? Arbitrary.map(
          Arbitrary.all({ href: url, title: maybe(words) }),
          ({ href, title }) => ({
            type,
            attrs: title === undefined ? { href } : { href, title }
          })
        )
      : Arbitrary.Constant({ type })
);

const marks = Arbitrary.map(Arbitrary.array(mark, { maxLength: 3 }), each =>
  each.filter(
    (one, index) => each.findIndex(other => other.type === one.type) === index
  )
);

const textOf = (
  each: Arbitrary.Arbitrary<string>
): Arbitrary.Arbitrary<RichTextNode> =>
  Arbitrary.map(
    Arbitrary.all({ text: each, marks }),
    ({ text: value, marks: on }) =>
      on.length === 0
        ? { type: 'text', text: value }
        : { type: 'text', text: value, marks: on }
  );

const text = textOf(words);

// A table cell's words: `|` would end the cell.
const cellText = Arbitrary.array(
  textOf(matching(new RegExp(`^[${SYMBOLS.replace('|', '')}]{1,10}$`))),
  { minLength: 1, maxLength: 3 }
);

// Opens with words: a line of nothing but breaks is an empty item, which
// Markdown spells no differently from a missing one.
const inline: Arbitrary.Arbitrary<Array<RichTextNode>> = Arbitrary.map(
  Arbitrary.all([
    text,
    Arbitrary.array(
      Arbitrary.flatMap(int(0, 4), pick =>
        pick === 0
          ? Arbitrary.Constant<RichTextNode>({ type: 'hardBreak' })
          : text
      ),
      { maxLength: 4 }
    )
  ]),
  ([first, rest]) => [first, ...rest]
);

const paragraph = Arbitrary.map(inline, content => ({
  type: 'paragraph',
  content
}));

/** A few paragraphs without line breaks. */
export const paragraphs = Arbitrary.array(
  Arbitrary.map(
    Arbitrary.array(text, { minLength: 1, maxLength: 3 }),
    content => ({
      type: 'paragraph',
      content
    })
  ),
  { minLength: 1, maxLength: 4 }
);

// A heading is one Markdown line: a line break in one reads back as a space.
const headingText = Arbitrary.array(text, { minLength: 1, maxLength: 4 });

const props = Arbitrary.map(
  Arbitrary.array(
    Arbitrary.all([
      matching(/^[a-z][a-zA-Z]{0,6}$/),
      Arbitrary.schema(Schema.Json)
    ]),
    { maxLength: 3 }
  ),
  entries => Object.fromEntries(entries)
);

const heading = Arbitrary.map(
  Arbitrary.all([int(1, 6), headingText]),
  ([level, content]): RichTextNode => ({
    type: 'heading',
    attrs: { level },
    content
  })
);

const code = Arbitrary.map(
  Arbitrary.all([maybe(matching(/^[a-z]{1,6}$/)), matching(/^[ -~\n]{1,30}$/)]),
  ([language, value]) => {
    const node: RichTextNode = {
      type: 'codeBlock',
      content: [{ type: 'text', text: value }]
    };

    if (language !== undefined) node.attrs = { language };

    return node;
  }
);

const image = Arbitrary.map(
  Arbitrary.all({ src: url, alt: maybe(words), title: maybe(words) }),
  ({ src, alt, title }): RichTextNode => {
    const attrs: NonNullable<RichTextNode['attrs']> = { src };

    if (alt !== undefined) attrs.alt = alt;
    if (title !== undefined) attrs.title = title;

    return { type: 'image', attrs };
  }
);

const table = Arbitrary.flatMap(int(1, 3), columns =>
  Arbitrary.map(
    Arbitrary.all([
      Arbitrary.array(oneOf(['left', 'right', 'center', 'none']), {
        minLength: columns,
        maxLength: columns
      }),
      Arbitrary.array(
        Arbitrary.array(cellText, { minLength: columns, maxLength: columns }),
        { minLength: 1, maxLength: 3 }
      )
    ]),
    ([align, rows]): RichTextNode => ({
      type: 'table',
      attrs: { align: align.map(each => (each === 'none' ? null : each)) },
      content: rows.map((cells, row) => ({
        type: 'tableRow',
        content: cells.map(cell => ({
          type: row === 0 ? 'tableHeader' : 'tableCell',
          content: [{ type: 'paragraph', content: cell }]
        }))
      }))
    })
  )
);

/** Blocks that hold no other blocks. */
const LEAVES = {
  paragraph,
  heading,
  code,
  rule: Arbitrary.Constant({ type: 'horizontalRule' }),
  image,
  table
} satisfies Record<string, Arbitrary.Arbitrary<RichTextNode>>;

/** Blocks that hold others: `inner` is what they hold. */
function containers(inner: Arbitrary.Arbitrary<Array<RichTextNode>>) {
  // A list item opens with a paragraph, as the editor's schema requires.
  const items = (type: string) =>
    Arbitrary.array(
      Arbitrary.map(
        Arbitrary.all([
          paragraph,
          maybe(inner),
          Arbitrary.schema(Schema.Boolean)
        ]),
        ([first, rest, checked]): RichTextNode => ({
          type,
          attrs: type === 'taskItem' ? { checked } : {},
          content: [first, ...(rest ?? [])]
        })
      ),
      { minLength: 1, maxLength: 3 }
    );

  return {
    quote: Arbitrary.map(inner, content => ({ type: 'blockquote', content })),
    bullets: Arbitrary.map(items('listItem'), content => ({
      type: 'bulletList',
      content
    })),
    ordered: Arbitrary.map(
      Arbitrary.all([int(1, 20), items('listItem')]),
      ([start, content]) => ({ type: 'orderedList', attrs: { start }, content })
    ),
    tasks: Arbitrary.map(items('taskItem'), content => ({
      type: 'taskList',
      content
    })),
    block: Arbitrary.map(
      Arbitrary.all([matching(/^[A-Z][a-zA-Z]{0,8}$/), props, maybe(inner)]),
      ([name, attrsProps, content]) => {
        const node: RichTextNode = {
          type: 'block',
          attrs: { name, props: attrsProps }
        };

        if (content !== undefined) node.content = content;

        return node;
      }
    )
  };
}

function blocks(depth: number): Arbitrary.Arbitrary<Array<RichTextNode>> {
  const inner =
    depth > 0 ? blocks(depth - 1) : Arbitrary.map(paragraph, one => [one]);
  const kinds = new Map<string, Arbitrary.Arbitrary<RichTextNode>>(
    Object.entries({ ...LEAVES, ...containers(inner) })
  );
  const block = Arbitrary.flatMap(
    oneOf([...kinds.keys()]),
    kind => kinds.get(kind) ?? paragraph
  );

  return Arbitrary.array(block, { minLength: 1, maxLength: 4 });
}

export const doc = Arbitrary.map(blocks(2), content => ({
  type: 'doc' as const,
  content
}));

// ProseMirror keeps marks in one order, so the same set is the same marks.
const markSet = (node: RichTextNode) =>
  (node.marks ?? [])
    .map(mark => JSON.stringify(mark))
    .sort()
    .join();

const sameMarks = (a: RichTextNode, b: RichTextNode) =>
  markSet(a) === markSet(b);

const emptyText = (node: RichTextNode) =>
  node.type === 'text' && (node.text ?? '') === '';

const joins = (a: RichTextNode, b: RichTextNode) =>
  a.type === 'text' && b.type === 'text' && sameMarks(a, b);

/** Text nodes as ProseMirror keeps them: none empty, and neighbours with the same marks joined. */
function texts(nodes: ReadonlyArray<RichTextNode>): Array<RichTextNode> {
  const out: Array<RichTextNode> = [];

  for (const node of nodes.filter(each => !emptyText(each))) {
    const last = out.at(-1);

    if (last !== undefined && joins(last, node))
      out[out.length - 1] = { ...last, text: `${last.text}${node.text}` };
    else out.push(node);
  }

  return out;
}

/**
 * The document as ProseMirror holds it. Shrinking a failure can reach values
 * the generators never make, so properties apply this to what they are given.
 */
export function normalized<T extends { content?: ReadonlyArray<RichTextNode> }>(
  node: T
): T {
  if (node.content === undefined) return node;

  return { ...node, content: texts(node.content).map(normalized) };
}

/** Attributes without the ones that only restate a default. */
function attrsOf(attrs: RichTextNode['attrs']): RichTextNode['attrs'] {
  const kept = Object.entries(attrs ?? {}).filter(
    ([, value]) =>
      value !== undefined && value !== null && value !== '' && value !== false
  );

  // Through JSON, as Markdown keeps attribute data: -0 is 0 there.
  return kept.length === 0
    ? undefined
    : JSON.parse(JSON.stringify(Object.fromEntries(kept)));
}

const canonicalMark = (mark: RichTextMark): RichTextMark => {
  const attrs = attrsOf(mark.attrs);
  const out: RichTextMark = { type: mark.type };

  if (attrs !== undefined) out.attrs = attrs;

  return out;
};

/** A line's content without the breaks that end it, which show as nothing. */
const trimmed = (node: RichTextNode, content: ReadonlyArray<RichTextNode>) =>
  node.type === 'paragraph' || node.type === 'heading'
    ? content.slice(
        0,
        content.findLastIndex(child => child.type !== 'hardBreak') + 1
      )
    : content;

/**
 * One spelling of a document, for comparing two: marks in a fixed order,
 * no attributes that restate a default, no line break ending a line, and no
 * empty paragraph, which is a blank line Markdown cannot spell.
 */
export function canonical(node: RichTextNode): RichTextNode {
  const out: RichTextNode = { type: node.type };
  const attrs = attrsOf(node.attrs);
  const marks = (node.marks ?? [])
    .map(canonicalMark)
    .toSorted((a, b) => a.type.localeCompare(b.type));

  if (attrs !== undefined) out.attrs = attrs;
  if (node.text !== undefined) out.text = node.text;
  if (marks.length > 0) out.marks = marks;
  if (node.content !== undefined)
    out.content = texts(trimmed(node, node.content))
      .map(canonical)
      .filter(
        child => child.type !== 'paragraph' || (child.content ?? []).length > 0
      );

  return out;
}
