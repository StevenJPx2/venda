// Files fetched from an address on the web into the library. The fetching is
// a service: real requests on a server, made-up files in the simulation.
import type { Named } from '@gdp-ts/core';
import { InvalidMedia, type UserId } from '@venda/contract';
import { Context, Effect } from 'effect';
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

const addressOf = (text: string) =>
  Effect.gen(function* () {
    const url = URL.parse(text.trim());

    if (url === null || !['http:', 'https:'].includes(url.protocol))
      return yield* new InvalidMedia({
        message: 'Give an address that starts with https:// or http://'
      });

    return url;
  });

/** The file at `url`, uploaded by `user` into `folder`, with the same checks as an upload. */
export const importMedia = <A>(
  user: Named<A, UserId>,
  input: { readonly url: string; readonly folder?: string | undefined },
  origin: string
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
