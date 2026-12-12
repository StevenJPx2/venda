import { MAX_CONTENT_BYTES, MAX_WRITE_BYTES } from '@venda/contract';
import { holdsAsync, oneOf } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { expect, it } from 'vitest';
import { limitContentRequest } from '../src/content-limit';

const LIMITS = new Map([
  ['/api/admin/files', MAX_WRITE_BYTES],
  ['/api/admin/import', MAX_WRITE_BYTES],
  ['/api/admin/site', MAX_CONTENT_BYTES],
  ['/api/admin/collections/blog/entries/a/copy', MAX_CONTENT_BYTES],
  ['/api/auth/sign-in', undefined],
  ['/api/admin/sites', undefined]
]);

/** A body streamed in `pieces` chunks. */
const streamOf = (bytes: Uint8Array, pieces: number) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const step = Math.ceil(bytes.byteLength / pieces) || 1;

      for (let at = 0; at < bytes.byteLength; at += step)
        controller.enqueue(bytes.slice(at, at + step));

      controller.close();
    }
  });

const int = (minimum: number, maximum: number) =>
  Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum, maximum })));

it("refuses a body past its route's limit, however it is streamed, and passes the rest whole", async () => {
  await holdsAsync(
    Arbitrary.all([oneOf([...LIMITS.keys()]), int(-2, 2), int(1, 5)]),
    async ([path, offset, pieces]) => {
      const limit = LIMITS.get(path) ?? MAX_CONTENT_BYTES;
      const bytes = new Uint8Array(Math.max(0, limit + offset)).fill(120);
      // Node needs `duplex` to send a stream; Workers' types do not know it.
      const init = {
        method: 'POST',
        body: streamOf(bytes, pieces),
        duplex: 'half'
      };
      const answer = await limitContentRequest(
        new Request(`http://venda.test${path}`, init)
      );

      if (LIMITS.get(path) !== undefined && bytes.byteLength > limit) {
        expect(answer).toBeInstanceOf(Response);
        expect(answer instanceof Response && answer.status).toBe(413);
      } else {
        expect(answer).toBeInstanceOf(Request);
        expect(Buffer.from(await answer.arrayBuffer()).equals(bytes)).toBe(
          true
        );
        expect(answer instanceof Request && answer.method).toBe('POST');
      }
    },
    { runs: 24 }
  );
});

it('lets a request without a body through untouched', async () => {
  const request = new Request('http://venda.test/api/admin/files');

  expect(await limitContentRequest(request)).toBe(request);
});
