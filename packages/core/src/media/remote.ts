// Files fetched from an address on the web into the library. The fetching is
// a service: real requests on a server, made-up files in the simulation.
// Only public http(s) addresses are fetched: a private, loopback or
// link-local host (or a name that is plainly one) is refused, so an import
// cannot be used to reach the network the server itself sits on.
import type { Named } from '@gdp-ts/core';
import { InvalidMedia, type UserId } from '@venda/contract';
import { Context, Effect } from 'effect';
import { ipv6Groups } from '../address';
import type { CanEditFiles } from '../auth/proofs/can-edit-files';
import { uploadMedia } from './media';

export interface RemoteFile {
  readonly name: string;
  readonly type: string;
  readonly bytes: Uint8Array;
}

export class RemoteFiles extends Context.Service<
  RemoteFiles,
  {
    /** The file at an http(s) address; InvalidMedia when it cannot be had. */
    readonly fetch: (url: URL) => Effect.Effect<RemoteFile, InvalidMedia>;
  }
>()('venda/RemoteFiles') {}

const ipv4Parts = (host: string): Array<number> | undefined => {
  const parts = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);

  if (parts === null) return undefined;

  const numbers = parts.slice(1).map(Number);

  return numbers.every(each => each >= 0 && each <= 255) ? numbers : undefined;
};

// [first octet, lowest and highest second octet] of the private ranges.
const PRIVATE_V4: ReadonlyArray<readonly [number, number, number]> = [
  [172, 16, 31],
  [192, 168, 168],
  [192, 0, 0],
  [169, 254, 254],
  [100, 64, 127],
  [198, 18, 19]
];

const privateV4 = (parts: ReadonlyArray<number>) => {
  const [first, second] = parts;

  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first !== undefined && first >= 224) ||
    PRIVATE_V4.some(
      ([network, lowest, highest]) =>
        first === network &&
        second !== undefined &&
        second >= lowest &&
        second <= highest
    )
  );
};

const privateV6Head = (first: number | undefined, second: number | undefined) =>
  first !== undefined &&
  ((first & 0xffc0) === 0xfe80 ||
    (first & 0xfe00) === 0xfc00 ||
    (first & 0xff00) === 0xff00 ||
    (first === 0x2001 && second === 0x0db8) ||
    (first === 0x0100 && second === 0));

const privateV6 = (groups: ReadonlyArray<number>) => {
  const [first, second] = groups;

  return (
    groups.every(each => each === 0) ||
    (groups.slice(0, 7).every(each => each === 0) && groups[7] === 1) ||
    privateV6Head(first, second)
  );
};

const localName = (host: string) =>
  host === 'localhost' ||
  host.endsWith('.localhost') ||
  host.endsWith('.local') ||
  host.endsWith('.internal');

/**
 * Whether `url` is a public http(s) address an import may fetch. Names are
 * taken at face value; the fetch itself checks every redirect hop again.
 */
export const isPublicHttpUrl = (url: URL): boolean => {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;

  const host = url.hostname
    .toLowerCase()
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .replace(/\.$/, '');

  if (host === '' || localName(host)) return false;

  const mapped = /^::ffff:(.+)$/.exec(host);
  const ipv4 = ipv4Parts(mapped?.[1] ?? host);

  if (ipv4 !== undefined) return !privateV4(ipv4);

  const groups = ipv6Groups(host);

  return groups === undefined ? true : !privateV6(groups);
};

const addressOf = (text: string) =>
  Effect.gen(function* () {
    const url = URL.parse(text.trim());

    if (url === null || !['http:', 'https:'].includes(url.protocol))
      return yield* new InvalidMedia({
        message: 'Give an address that starts with https:// or http://'
      });

    if (!isPublicHttpUrl(url))
      return yield* new InvalidMedia({
        message: 'Files cannot be imported from a private address'
      });

    return url;
  });

/** The file at `url`, uploaded by `user` into `folder`, with the same checks as an upload. */
export const importMedia = <A>(
  user: Named<A, UserId>,
  input: { readonly url: string; readonly folder?: string | undefined },
  origin: string,
  _proof: CanEditFiles<A>
) =>
  Effect.gen(function* () {
    const url = yield* addressOf(input.url);
    const file = yield* (yield* RemoteFiles).fetch(url);

    return yield* uploadMedia(
      user,
      { ...file, folder: input.folder ?? '' },
      origin
    );
  });
