import { holds, oneOf } from '@venda/testing';
import { Arbitrary } from 'effect';
import { expect, it } from 'vitest';
import { BLOCK_TYPES, blockTypeOf } from '../src/blocks';

it('offers each block type once, each with its own label and icon', () => {
  for (const key of ['type', 'label', 'icon'] as const)
    expect(new Set(BLOCK_TYPES.map(choice => choice[key])).size).toBe(
      BLOCK_TYPES.length
    );
});

it("reads a block's type from its node, and none for blocks without text", () => {
  holds(
    Arbitrary.all([
      oneOf([
        'paragraph',
        'heading',
        'bulletList',
        'orderedList',
        'blockquote',
        'codeBlock',
        'horizontalRule',
        'keptBlock',
        'image'
      ]),
      oneOf([1, 2, 3, 4])
    ]),
    ([name, level]) => {
      const type = blockTypeOf({ type: { name }, attrs: { level } });

      if (name === 'heading')
        expect(type).toBe(level === 3 ? 'heading3' : 'heading2');
      else if (BLOCK_TYPES.some(choice => choice.type === name))
        expect(type).toBe(name);
      else expect(type).toBeNull();
    }
  );
});
