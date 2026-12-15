// The core's RemoteFiles over fetch: the address and every redirect hop are
// checked as public http(s) before they are fetched, redirects are followed
// by hand (at most five), and the body is read up to the library's size
// limit. The type is the one the address answers with.
import { InvalidMedia, MAX_MEDIA_BYTES } from '@venda/contract';
import { isPublicHttpUrl, type RemoteFile } from '@venda/core/media';
import { Effect } from 'effect';
import { boundedBody } from './content-limit';

const refused = (message: string) => new InvalidMedia({ message });

const REDIRECTS = [301, 302, 303, 307, 308];
const MAX_REDIRECTS = 5;

/** The address's last segment, as a file name. */
const nameOf = (url: URL) =>
  decodeURIComponent(url.pathname.split('/').at(-1) ?? '') || 'file';

/** The next address after a redirect response, or undefined when it landed. */
const afterRedirect = (response: Response, url: URL, hop: number) => {
  if (!REDIRECTS.includes(response.status)) return undefined;

  const location = response.headers.get('location');

  if (location === null || hop === MAX_REDIRECTS)
    throw refused('The address redirected too many times');

  return new URL(location, url);
};

async function fetched(start: URL): Promise<RemoteFile> {
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicHttpUrl(url))
      throw refused('Files cannot be imported from a private address');

    const response = await fetch(url, { redirect: 'manual' });

    const next = afterRedirect(response, url, hop);

    if (next !== undefined) {
      url = next;
      continue;
    }

    if (!response.ok || response.body === null)
      throw refused('The address answered ' + response.status);

    const bytes = await boundedBody(response.body, MAX_MEDIA_BYTES);

    if (bytes === null) throw refused('Files can be at most 25 MB');

    return {
      name: nameOf(url),
      type: (response.headers.get('content-type') ?? '')
        .replace(/;.*$/s, '')
        .trim()
        .toLowerCase(),
      bytes
    };
  }

  throw refused('The address redirected too many times');
}

export const fetchRemoteFiles = {
  fetch: (url: URL) =>
    Effect.tryPromise({
      try: () => fetched(url),
      catch: cause =>
        cause instanceof InvalidMedia
          ? cause
          : refused('Could not fetch ' + url.host)
    })
};
