import type { RichTextDoc, RichTextNode } from '@venda/richtext';
import { Result } from 'effect';
import { holds, matching } from '@venda/testing';
import { describe, expect, it } from 'vitest';
import { docToMarkdown, markdownToDoc } from '../src';
import {
  canonical,
  doc as documents,
  normalized,
  paragraphs,
  plainText
} from './docs';

function read(source: string): RichTextDoc {
  const result = markdownToDoc(source);

  if (Result.isFailure(result))
    throw new Error(`could not read: ${result.failure.message}`);

  return result.success;
}

/** Markdown in, then out and back in: the document and the output are both stable. */
function roundTrip(source: string) {
  const doc = read(source);
  const written = docToMarkdown(doc);

  expect(read(written)).toEqual(doc);
  expect(docToMarkdown(read(written))).toBe(written);

  return { doc, written };
}

const EVERYTHING = `# Grace and truth

A paragraph with **bold**, _italic_, ~~struck~~, \`code\`, a [link](https://example.com "Example"),
H<sub>2</sub>O and x<sup>2</sup>, and an <u>underline</u>. Soft
breaks become spaces.\\
A hard break, then **bold _and italic_** text.

![A hill](/media/hill.jpg "Morning")

> Quoted, with a [reference][ref].

- one
- two
  - nested

3. three
4. four

- [x] done
- [ ] todo

\`\`\`ts
const answer = 42;
\`\`\`

---

| Name | Count |
| :--- | ----: |
| Ann  | 3     |

A note.[^1]

<Callout tone="warn" open count={3} meta={{ "a": [1, 2] }}>
  Watch **out**.
</Callout>

<Video src="/media/clip.mp4" />

Inline <Badge color="blue">new</Badge> tag.

[^1]: The footnote.

[ref]: https://example.com/ref
`;

describe('markdownToDoc and docToMarkdown: round trip', () => {
  it('round-trips every construct', () => {
    const { doc, written } = roundTrip(EVERYTHING);
    const types = doc.content.map(node => node.type);

    expect(read(written)).toEqual(doc);

    expect(types).toEqual([
      'heading',
      'paragraph',
      'image',
      'blockquote',
      'bulletList',
      'orderedList',
      'taskList',
      'codeBlock',
      'horizontalRule',
      'table',
      'paragraph',
      'block',
      'block',
      'paragraph',
      'footnoteDefinition'
    ]);
  });
});

describe('markdownToDoc and docToMarkdown: reading constructs', () => {
  it('reads marks, including sup and sub tags', () => {
    const [, paragraph] = read(EVERYTHING).content;
    const marked = (paragraph?.content ?? [])
      .filter(node => node.marks?.length)
      .map(node => [node.text, node.marks?.map(mark => mark.type).join('+')]);

    expect(marked).toEqual(
      expect.arrayContaining([
        ['bold', 'bold'],
        ['italic', 'italic'],
        ['struck', 'strike'],
        ['code', 'code'],
        ['link', 'link'],
        ['2', 'subscript'],
        ['2', 'superscript'],
        ['underline', 'underline'],
        ['and italic', 'bold+italic']
      ])
    );
    expect(paragraph?.content?.some(node => node.type === 'hardBreak')).toBe(
      true
    );
    expect(
      paragraph?.content?.some(node => node.text?.includes('Soft breaks'))
    ).toBe(true);
  });

  it('reads block tags with their attributes as data', () => {
    const blocks = read(EVERYTHING).content.filter(
      node => node.type === 'block'
    );

    expect(blocks[0]?.attrs).toEqual({
      name: 'Callout',
      props: { tone: 'warn', open: true, count: 3, meta: { a: [1, 2] } }
    });
    expect(blocks[0]?.content?.[0]?.type).toBe('paragraph');
    expect(blocks[1]).toEqual({
      type: 'block',
      attrs: { name: 'Video', props: { src: '/media/clip.mp4' } }
    });
  });

  it('resolves reference links and keeps lists, tasks and tables', () => {
    const doc = read(EVERYTHING);
    const find = (type: string) => doc.content.find(node => node.type === type);

    expect(JSON.stringify(find('blockquote'))).toContain(
      'https://example.com/ref'
    );
    expect(find('orderedList')?.attrs).toEqual({ start: 3 });
    expect(find('taskList')?.content?.map(item => item.attrs?.checked)).toEqual(
      [true, false]
    );
    expect(find('table')?.attrs).toEqual({ align: ['left', 'right'] });
    expect(find('table')?.content?.[0]?.content?.[0]?.type).toBe('tableHeader');
  });
});

describe('edge cases', () => {
  it('drops a trailing line break, which Markdown cannot spell', () => {
    const doc: RichTextDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Yours,' }, { type: 'hardBreak' }]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Ann', marks: [{ type: 'bold' }] }]
        }
      ]
    };

    expect(read(docToMarkdown(doc)).content[0]?.content).toEqual([
      { type: 'text', text: 'Yours,' }
    ]);
  });

  it.each([
    ['nested marks', 'Some **bold _both_ and** plain _italic **both**_.\n'],
    ['adjacent marks', '**a**_b_ and `x` **`y`**\n'],
    [
      'escapes',
      'Stars \\* and \\_ underscores, \\<not a tag>, and {braces}.\n'
    ],
    ['a linked image', '[![Alt](/a.png)](https://example.com)\n'],
    ['empty document', '']
  ])('round-trips %s', (_name, source) => {
    roundTrip(source);
  });

  it.each([
    ['an expression attribute', '<Chart data={load()} />'],
    ['a spread attribute', '<Chart {...props} />'],
    ['a fragment', '<>hi</>'],
    ['an unclosed tag', '<Callout>\n\nNo end']
  ])('rejects %s at its line', (_name, tag) => {
    holds(
      matching(/^(?:Some words\.\n\n){0,4}$/),
      before => {
        const result = markdownToDoc(`${before}${tag}`);

        if (Result.isSuccess(result)) throw new Error('expected a rejection');

        expect(result.failure.message).not.toBe('');
        expect([undefined, before.split('\n').length]).toContain(
          result.failure.line
        );
      },
      { runs: 10 }
    );
  });
});

/** Every text node's characters but spaces, in order. */
function words(node: { content?: ReadonlyArray<RichTextNodeLike> }): string {
  const out: Array<string> = [];
  const walk = (each: RichTextNodeLike) => {
    if (each.text !== undefined) out.push(each.text);

    each.content?.forEach(walk);
  };

  node.content?.forEach(walk);

  return out.join('').replace(/\s+/g, '');
}

interface RichTextNodeLike {
  readonly text?: string;
  readonly content?: ReadonlyArray<RichTextNodeLike>;
}

describe('markdownToDoc and docToMarkdown: generated documents', () => {
  it('writes Markdown that reads back, and writes the same again', () => {
    holds(documents, generated => {
      const written = docToMarkdown(normalized(generated));

      expect(
        docToMarkdown(read(written)),
        JSON.stringify(normalized(generated))
      ).toBe(written);
    });
  });

  it('keeps every word through writing and reading', () => {
    holds(documents, generated => {
      const each = normalized(generated);

      expect(words(read(docToMarkdown(each))), docToMarkdown(each)).toBe(
        words(each)
      );
    });
  });

  it('reads back the same document', () => {
    holds(documents, generated => {
      const each = normalized(generated);

      expect(canonical(read(docToMarkdown(each))), docToMarkdown(each)).toEqual(
        canonical(each)
      );
    });
  });

  it('writes the same Markdown whatever order a node lists its marks in', () => {
    const reversed = (node: RichTextNode): RichTextNode => {
      const out = { ...node };

      if (node.marks !== undefined) out.marks = node.marks.toReversed();
      if (node.content !== undefined) out.content = node.content.map(reversed);

      return out;
    };

    holds(documents, generated => {
      const each = normalized(generated);

      expect(
        docToMarkdown({ ...each, content: each.content.map(reversed) })
      ).toBe(docToMarkdown(each));
    });
  });

  it('keeps lists tight: one-paragraph items have no blank line between them', () => {
    holds(paragraphs, items => {
      const written = docToMarkdown({
        content: [
          {
            type: 'bulletList',
            content: items.map(item => ({ type: 'listItem', content: [item] }))
          }
        ]
      });

      expect(written).not.toMatch(/\n\n./);
    });
  });

  it('escapes every character Markdown gives meaning to', () => {
    holds(plainText, text => {
      const doc: RichTextDoc = {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
      };

      expect(read(docToMarkdown(doc))).toEqual(doc);
    });
  });

  it('reads any text without throwing', () => {
    holds(matching(/^[ -~\n]{0,60}$/), text => {
      markdownToDoc(text);
    });
  });
});
