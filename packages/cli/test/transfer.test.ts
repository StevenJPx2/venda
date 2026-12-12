import { MAX_FILES_PER_WRITE, MAX_WRITE_BYTES } from '@venda/contract';
import { holds } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { expect, it } from 'vitest';
import { batchesOf, type FolderFile } from '../src/commands/transfer';

const size = (file: FolderFile) =>
  new TextEncoder().encode(JSON.stringify(file)).byteLength;

// Files from a few bytes to several megabytes, and many of them.
const files = Arbitrary.map(
  Arbitrary.array(
    Arbitrary.schema(
      Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 6_000_000 }))
    ),
    { maxLength: 500 }
  ),
  lengths =>
    lengths.map((length, index) => ({
      path: `blog/post-${index}.md`,
      text: 'x'.repeat(length % 7 === 0 ? length : length % 3000)
    }))
);

it('splits files into requests the API takes, keeping every file once, in order', () => {
  holds(
    files,
    each => {
      const batches = batchesOf(each);

      expect(batches.flat()).toEqual(each);

      for (const batch of batches) {
        expect(batch.length).toBeGreaterThan(0);
        expect(batch.length).toBeLessThanOrEqual(MAX_FILES_PER_WRITE);

        if (batch.length > 1)
          expect(batch.map(size).reduce((a, b) => a + b, 0)).toBeLessThan(
            MAX_WRITE_BYTES
          );
      }
    },
    { runs: 30 }
  );
});

it('fills each request before starting the next', () => {
  holds(
    files,
    each => {
      const batches = batchesOf(each);

      for (const [index, batch] of batches.slice(0, -1).entries()) {
        const next = batches[index + 1]?.[0];
        const full = batch.length === MAX_FILES_PER_WRITE;
        const bytes = batch.map(size).reduce((a, b) => a + b, 0);

        expect(
          full ||
            next === undefined ||
            bytes + size(next) > MAX_WRITE_BYTES * 0.8
        ).toBe(true);
      }
    },
    { runs: 30 }
  );
});
