// The core's RemoteFiles over fetch: one GET, following redirects, read up to
// the library's size limit. The type is the one the address answers with.
import { InvalidMedia, MAX_MEDIA_BYTES } from '@venda/contract';
import type { RemoteFile } from '@venda/core/media';
import { Effect } from 'effect';
import { boundedBody } from './content-limit';

const refused = (message: string) => new InvalidMedia({ message });

/** The address's last segment, as a file name. */
const nameOf = (url: URL) =>
  decodeURIComponent(url.pathname.split('/').at(-1) ?? '') || 'file';

async function fetched(url: URL): Promise<RemoteFile> {
  const response = await fetch(url, { redirect: 'follow' });

  if (!response.ok || response.body === null)
    throw refused(`The address answered ${response.status}`);

  const bytes = await boundedBody(response.body, MAX_MEDIA_BYTES);

  if (bytes === null) throw refused('Files can be at most 25 MB');

  return {
    name: nameOf(new URL(response.url || url)),
    type: (response.headers.get('content-type') ?? '')
      .replace(/;.*$/s, '')
      .trim()
      .toLowerCase(),
    bytes
  };
}

export const fetchRemoteFiles = {
  fetch: (url: URL) =>
    Effect.tryPromise({
      try: () => fetched(url),
      catch: cause =>
        cause instanceof InvalidMedia
          ? cause
          : refused(`Could not fetch ${url.host}`)
    })
};
