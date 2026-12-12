// The media library (docs/plans/slice-7.md, part 2): files in R2, listed in
// the admin and served publicly by id.
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from 'effect/http-api';
import { Authentication, Forbidden } from './auth';

export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

/** Types the library takes: images, PDFs, audio and video. */
export const MEDIA_TYPE =
  /^(image\/(png|jpeg|gif|webp|avif|svg\+xml)|application\/pdf|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+)$/;

export class MediaItem extends Schema.Class<MediaItem>('venda/MediaItem')({
  id: Schema.String,
  name: Schema.String,
  type: Schema.String,
  size: Schema.Int,
  alt: Schema.String,
  /** Where the file is served, absolute. */
  url: Schema.String,
  uploadedAt: Schema.String
}) {}

export class MediaPage extends Schema.Class<MediaPage>('venda/MediaPage')({
  items: Schema.Array(MediaItem),
  nextCursor: Schema.NullOr(Schema.String)
}) {}

export class MediaNotFound extends Schema.TaggedError<MediaNotFound>()(
  'MediaNotFound',
  { id: Schema.String },
  { httpApiStatus: 404 }
) {}

export class InvalidMedia extends Schema.TaggedError<InvalidMedia>()(
  'InvalidMedia',
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

const params = { id: Schema.String };

export class MediaApi extends HttpApiGroup.make('media')
  .add(
    HttpApiEndpoint.get('list', '/admin/media', {
      query: {
        q: Schema.optional(Schema.String),
        cursor: Schema.optional(Schema.String)
      },
      success: MediaPage
    }),
    HttpApiEndpoint.post('upload', '/admin/media', {
      query: { name: Schema.String, type: Schema.String },
      payload: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
      success: MediaItem,
      error: InvalidMedia
    }),
    HttpApiEndpoint.patch('update', '/admin/media/:id', {
      params,
      payload: Schema.Struct({ alt: Schema.String }),
      success: MediaItem,
      error: [Forbidden, MediaNotFound]
    }),
    HttpApiEndpoint.delete('remove', '/admin/media/:id', {
      params,
      success: Schema.Null,
      error: [Forbidden, MediaNotFound]
    })
  )
  .middleware(Authentication) {}
