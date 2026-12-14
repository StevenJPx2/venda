import {
  ContentTooLarge,
  MAX_CONTENT_BYTES,
  MAX_MEDIA_BYTES,
  MAX_WRITE_BYTES
} from '@venda/contract';

// An upload, a replacement and an upload link's file.
const MEDIA_UPLOAD =
  /^\/api\/(admin\/media|admin\/media\/[\w-]+\/file|media\/uploads\/[\w-]+)$/;

/** How large a request body may be: one entry or the site's settings, or a batch of files. */
const limitFor = (url: string) => {
  const path = new URL(url).pathname;

  if (path === '/api/admin/files' || path === '/api/admin/import')
    return MAX_WRITE_BYTES;

  if (MEDIA_UPLOAD.test(path)) return MAX_MEDIA_BYTES;

  return path.startsWith('/api/admin/collections/') ||
    path.startsWith('/api/admin/models') ||
    path === '/api/admin/site'
    ? MAX_CONTENT_BYTES
    : undefined;
};

/** A body's bytes, or null once it passes `max`: streamed, so a lying length cannot get past. */
export async function boundedBody(
  body: ReadableStream<Uint8Array>,
  max: number
): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (;;) {
    const chunk = await reader.read();

    if (chunk.done) break;

    size += chunk.value.byteLength;

    if (size > max) {
      await reader.cancel();

      return null;
    }

    chunks.push(chunk.value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
}

/** Bound streams as well as declared lengths before the API decodes JSON. */
export async function limitContentRequest(
  request: Request
): Promise<Request | Response> {
  const max = limitFor(request.url);

  if (!request.body || max === undefined) return request;

  const body = await boundedBody(request.body, max);

  return body === null
    ? Response.json(new ContentTooLarge(), { status: 413 })
    : new Request(request, { method: request.method, body });
}
