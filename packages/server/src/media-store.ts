// The core's MediaStore over the `media` storage mount: R2 on Workers,
// memory in the simulation.
import { MediaStore, MediaStoreError } from '@venda/core/media';
import { Effect, Layer, Option } from 'effect';

/** The parts of a Nitro storage mount the media store uses. */
export interface MediaMount {
  getItemRaw(key: string): Promise<Uint8Array | ArrayBuffer | null>;
  setItemRaw(key: string, value: Uint8Array): Promise<void>;
  removeItem(key: string): Promise<void>;
  getKeys(base: string): Promise<string[]>;
}

const failure = (message: string) => (cause: unknown) =>
  new MediaStoreError({ message, cause });

/** The bytes a driver hands back: R2 gives an ArrayBuffer, memory what it was given. */
const bytesOf = (raw: Uint8Array | ArrayBuffer | null) => {
  if (raw === null) return Option.none();

  return Option.some(raw instanceof Uint8Array ? raw : new Uint8Array(raw));
};

/** The versions made of a file are kept under `<id>:…`. */
const removeVariants = (mount: MediaMount, id: string) =>
  Effect.tryPromise({
    try: async () => {
      for (const key of await mount.getKeys(id))
        if (key.startsWith(`${id}:`)) await mount.removeItem(key);
    },
    catch: failure(`Could not remove the versions of ${id}`)
  });

export const mediaStoreLayer = (mount: MediaMount) =>
  Layer.succeed(MediaStore, {
    put: (id, bytes) =>
      Effect.tryPromise({
        try: () => mount.setItemRaw(id, bytes),
        catch: failure(`Could not store ${id}`)
      }),
    get: id =>
      Effect.map(
        Effect.tryPromise({
          try: () => mount.getItemRaw(id),
          catch: failure(`Could not read ${id}`)
        }),
        bytesOf
      ),
    remove: id =>
      Effect.andThen(
        Effect.tryPromise({
          try: () => mount.removeItem(id),
          catch: failure(`Could not remove ${id}`)
        }),
        removeVariants(mount, id)
      ),
    removeVariants: id => removeVariants(mount, id)
  });
