// Where the media library's bytes live: R2 on Workers, memory in the
// simulation. Keys are file ids.
import { Context, type Effect, type Option, Schema } from 'effect';

export class MediaStoreError extends Schema.TaggedError<MediaStoreError>()(
  'MediaStoreError',
  {
    message: Schema.String,
    cause: Schema.optional(Schema.Defect())
  }
) {}

export class MediaStore extends Context.Service<
  MediaStore,
  {
    readonly put: (
      id: string,
      bytes: Uint8Array
    ) => Effect.Effect<void, MediaStoreError>;
    readonly get: (
      id: string
    ) => Effect.Effect<Option.Option<Uint8Array>, MediaStoreError>;
    readonly remove: (id: string) => Effect.Effect<void, MediaStoreError>;
    /** Removes the versions made of a file (`<id>:…`), leaving the original. */
    readonly removeVariants: (
      id: string
    ) => Effect.Effect<void, MediaStoreError>;
  }
>()('venda/core/media/MediaStore') {}
