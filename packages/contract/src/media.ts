// The media library (docs/plans/slice-7.md, part 2): files in R2, listed in
// the admin and served publicly by id.
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from 'effect/http-api';
import { IndexedEntry } from './admin-content';
import { Authentication, Forbidden } from './auth';

export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

/** Types the library takes: images, PDFs, audio and video. */
export const MEDIA_TYPE =
  /^(image\/(png|jpeg|gif|webp|avif|svg\+xml)|application\/pdf|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+)$/;

/** The widths and heights an image is made at: a request snaps up to the next. */
export const IMAGE_SIZES = [
  64, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840
] as const;

/** What `?format=` takes; without it a resized image is WebP. */
export const IMAGE_FORMATS = ['webp', 'avif', 'jpeg', 'png'] as const;

export type ImageFormat = (typeof IMAGE_FORMATS)[number];

/** What `?q=` snaps to; 75 without it. */
export const IMAGE_QUALITIES = [50, 75, 90] as const;

/** What a file is, for filtering: by its type's first part, PDFs as documents. */
export const MEDIA_KINDS = ['image', 'video', 'audio', 'document'] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];

/** A file's name as its address's last segment: letters, digits, dots and dashes. */
export const fileNameOf = (name: string) =>
  name
    .normalize('NFKD')
    .replaceAll(/[^\w.-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 120) || 'file';

/** A folder: lowercase words with hyphens, nested with slashes, like `team/2026`. */
export const MEDIA_FOLDER =
  /^(?:[a-z0-9]+(?:-[a-z0-9]+)*)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/** Where the subject of an image is: 0 to 1 across from the left, and down from the top. */
export const MediaFocus = Schema.Struct({
  x: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  y: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 }))
});

export class MediaItem extends Schema.Class<MediaItem>('venda/MediaItem')({
  id: Schema.String,
  name: Schema.String,
  type: Schema.String,
  size: Schema.Int,
  alt: Schema.String,
  caption: Schema.String,
  /** Empty for a file in no folder. */
  folder: Schema.String,
  /** Null for the middle. */
  focus: Schema.NullOr(MediaFocus),
  /** Goes up each time the file is replaced under its address. */
  version: Schema.Int,
  /** An image's size in pixels; null for other files, or when it could not be read. */
  width: Schema.NullOr(Schema.Int),
  height: Schema.NullOr(Schema.Int),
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

export class MediaFolder extends Schema.Class<MediaFolder>('venda/MediaFolder')(
  { name: Schema.String, count: Schema.Int }
) {}

export class UploadLink extends Schema.Class<UploadLink>('venda/UploadLink')({
  /** PUT one file here, with `?name=` and `?type=`, before `expiresAt`. */
  url: Schema.String,
  expiresAt: Schema.String
}) {}

export class UploadLinkNotFound extends Schema.TaggedError<UploadLinkNotFound>()(
  'UploadLinkNotFound',
  {},
  { httpApiStatus: 404 }
) {}

/** At most this many files in one bulk action. */
export const MAX_BULK_MEDIA = 100;

const params = { id: Schema.String };

export class MediaApi extends HttpApiGroup.make('media')
  .add(
    HttpApiEndpoint.get('list', '/admin/media', {
      query: {
        q: Schema.optional(Schema.String),
        cursor: Schema.optional(Schema.String),
        // Files in this folder and the folders inside it; empty for those in none.
        folder: Schema.optional(Schema.String),
        kind: Schema.optional(Schema.Literals(MEDIA_KINDS))
      },
      success: MediaPage,
      error: Forbidden
    }),
    HttpApiEndpoint.get('folders', '/admin/media/folders', {
      success: Schema.Array(MediaFolder),
      error: Forbidden
    }),
    HttpApiEndpoint.post('bulk', '/admin/media/bulk', {
      payload: Schema.Struct({
        ids: Schema.Array(Schema.String).check(
          Schema.isMaxLength(MAX_BULK_MEDIA)
        ),
        action: Schema.Literals(['move', 'delete']),
        // Where `move` puts them; empty for no folder.
        folder: Schema.optional(Schema.String)
      }),
      // How many files the action changed; ids no longer listed are skipped.
      success: Schema.Struct({ changed: Schema.Int }),
      error: [Forbidden, InvalidMedia]
    }),
    HttpApiEndpoint.post('upload', '/admin/media', {
      query: {
        name: Schema.String,
        type: Schema.String,
        folder: Schema.optional(Schema.String)
      },
      payload: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
      success: MediaItem,
      error: [Forbidden, InvalidMedia]
    }),
    HttpApiEndpoint.patch('update', '/admin/media/:id', {
      params,
      // Each given setting changes; the rest stay.
      payload: Schema.Struct({
        alt: Schema.optional(Schema.String),
        caption: Schema.optional(Schema.String),
        folder: Schema.optional(Schema.String),
        focus: Schema.optional(Schema.NullOr(MediaFocus))
      }),
      success: MediaItem,
      error: [Forbidden, MediaNotFound, InvalidMedia]
    }),
    HttpApiEndpoint.delete('remove', '/admin/media/:id', {
      params,
      success: Schema.Null,
      error: [Forbidden, MediaNotFound]
    }),
    // The entries whose file or saved edits use the file's address.
    HttpApiEndpoint.get('usage', '/admin/media/:id/usage', {
      params,
      success: Schema.Array(IndexedEntry),
      error: [Forbidden, MediaNotFound]
    }),
    // New bytes for the file, keeping its id and address.
    HttpApiEndpoint.put('replace', '/admin/media/:id/file', {
      params,
      query: { type: Schema.String },
      payload: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
      success: MediaItem,
      error: [Forbidden, MediaNotFound, InvalidMedia]
    }),
    // A file fetched from an address on the web, as an upload of it would be.
    // Administrators and editors only: the server fetches the address.
    HttpApiEndpoint.post('import', '/admin/media/import', {
      payload: Schema.Struct({
        url: Schema.String,
        folder: Schema.optional(Schema.String)
      }),
      success: MediaItem,
      error: [Forbidden, InvalidMedia]
    }),
    HttpApiEndpoint.post('uploadLink', '/admin/media/upload-links', {
      payload: Schema.Struct({ folder: Schema.optional(Schema.String) }),
      success: UploadLink,
      error: [Forbidden, InvalidMedia]
    })
  )
  .middleware(Authentication) {}

/** An upload link's one file: no sign-in, the link is the permission. */
export class MediaUploadApi extends HttpApiGroup.make('mediaUpload').add(
  HttpApiEndpoint.put('put', '/media/uploads/:token', {
    params: { token: Schema.String },
    query: { name: Schema.String, type: Schema.String },
    payload: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
    success: MediaItem,
    error: [InvalidMedia, UploadLinkNotFound]
  })
) {}
