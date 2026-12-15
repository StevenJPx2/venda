import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { Authentication, Forbidden, UserId } from './auth';
import {
  CollectionNotFound,
  EntryNotFound,
  SiteSettings,
  SocialLink,
  Theme
} from './content';
import { Redirect, REDIRECT_STATUSES } from './redirects';

const entryFields = {
  collection: Schema.String,
  slug: Schema.String
};

export const EntryRef = Schema.Struct(entryFields).pipe(
  Schema.brand('EntryRef')
);

export type EntryRef = typeof EntryRef.Type;

export const MAX_CONTENT_BYTES = 1_048_576;

export class ContentTooLarge extends Schema.TaggedError<ContentTooLarge>()(
  'ContentTooLarge',
  {},
  { httpApiStatus: 413 }
) {}

export class Conflict extends Schema.TaggedError<Conflict>()(
  'Conflict',
  { path: Schema.String, sha: Schema.NullOr(Schema.String) },
  { httpApiStatus: 409 }
) {}

/** Content kept changing under a write or a read; nothing was written, so retry. */
export class WriteBusy extends Schema.TaggedError<WriteBusy>()(
  'WriteBusy',
  {},
  { httpApiStatus: 409 }
) {}

export class EditedElsewhere extends Schema.TaggedError<EditedElsewhere>()(
  'EditedElsewhere',
  { revision: Schema.Int },
  { httpApiStatus: 409 }
) {}

export class EntryTrashed extends Schema.TaggedError<EntryTrashed>()(
  'EntryTrashed',
  entryFields,
  { httpApiStatus: 409 }
) {}

export class SlugTaken extends Schema.TaggedError<SlugTaken>()(
  'SlugTaken',
  { slug: Schema.String },
  { httpApiStatus: 409 }
) {}

export class InvalidContent extends Schema.TaggedError<InvalidContent>()(
  'InvalidContent',
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export class WorkingCopy extends Schema.Class<WorkingCopy>('venda/WorkingCopy')(
  {
    ...entryFields,
    revision: Schema.Int,
    /** The file the copy started from; null for an entry that has no file yet. */
    baseSha: Schema.NullOr(Schema.String),
    data: Schema.Record(Schema.String, Schema.Json),
    publishedAt: Schema.NullOr(Schema.String),
    /** When reads stop showing it once published; null for never. */
    unpublishAt: Schema.NullOr(Schema.String),
    dirty: Schema.Boolean,
    changedOutside: Schema.Boolean,
    currentSha: Schema.NullOr(Schema.String),
    ownerId: Schema.NullOr(UserId),
    updatedBy: Schema.NullOr(UserId),
    updatedAt: Schema.NullOr(Schema.String),
    canPublish: Schema.Boolean,
    indexProblem: Schema.NullOr(Schema.String)
  }
) {}

const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const base = '/admin/collections/:collection/entries/:slug';
const errors = [
  ContentTooLarge,
  CollectionNotFound,
  EntryNotFound,
  EntryTrashed,
  Forbidden,
  EditedElsewhere,
  InvalidContent,
  Conflict,
  SlugTaken,
  WriteBusy
] as const;

/** One version of an entry's file, newest first in its history. */
export class EntryRevision extends Schema.Class<EntryRevision>(
  'venda/EntryRevision'
)({
  id: Schema.Int,
  message: Schema.String,
  authorName: Schema.String,
  createdAt: Schema.String,
  /** The file was removed (trashed or unpublished away) in this version. */
  removed: Schema.Boolean
}) {}

/** An entry as one version of its file had it, read with today's model. */
export class EntryVersion extends Schema.Class<EntryVersion>(
  'venda/EntryVersion'
)({
  id: Schema.Int,
  createdAt: Schema.String,
  authorName: Schema.String,
  draft: Schema.Boolean,
  publishedAt: Schema.NullOr(Schema.String),
  unpublishAt: Schema.NullOr(Schema.String),
  data: Schema.Record(Schema.String, Schema.Json)
}) {}

/** The site's settings file as the admin edits it, with the SHA it was read at. */
export class SiteDocument extends Schema.Class<SiteDocument>(
  'venda/SiteDocument'
)({
  settings: SiteSettings,
  redirects: Schema.Array(Redirect),
  /** Paths search engines are asked not to visit. */
  robots: Schema.Array(Schema.String),
  /** Null while `site.ts` does not exist. */
  sha: Schema.NullOr(Schema.String)
}) {}

/**
 * Settings to change in `site.ts`; those left out stay as they are, and an
 * empty value removes one.
 */
export const SiteChanges = Schema.Struct({
  baseSha: Schema.NullOr(Schema.String),
  name: Schema.optionalKey(Schema.NullOr(Schema.String)),
  url: Schema.optionalKey(Schema.NullOr(Schema.String)),
  screens: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  locales: Schema.optionalKey(Schema.Array(Schema.String)),
  description: Schema.optionalKey(Schema.NullOr(Schema.String)),
  logo: Schema.optionalKey(Schema.NullOr(Schema.String)),
  social: Schema.optionalKey(Schema.Array(SocialLink)),
  theme: Schema.optionalKey(Theme),
  robots: Schema.optionalKey(Schema.Array(Schema.String)),
  redirects: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        from: Schema.String,
        to: Schema.String,
        status: Schema.Literals(REDIRECT_STATUSES)
      })
    )
  )
});

export type SiteChanges = typeof SiteChanges.Type;

/** A link to an entry's saved edits; the token opens `GET /api/preview/:token`. */
export class Preview extends Schema.Class<Preview>('venda/Preview')({
  token: Schema.String,
  expiresAt: Schema.String
}) {}

export class ContentWriteApi extends HttpApiGroup.make('contentWrite')
  .add(
    HttpApiEndpoint.post('create', '/admin/collections/:collection/entries', {
      params: { collection: Schema.String },
      payload: Schema.Struct({
        slug: Schema.String,
        data: Schema.Record(Schema.String, Schema.Json)
      }),
      success: WorkingCopy,
      error: errors
    }),
    HttpApiEndpoint.get('site', '/admin/site', {
      success: SiteDocument,
      error: [Forbidden, InvalidContent]
    }),
    HttpApiEndpoint.put('saveSite', '/admin/site', {
      payload: SiteChanges,
      success: SiteDocument,
      error: [Forbidden, Conflict, InvalidContent, ContentTooLarge, WriteBusy]
    }),
    HttpApiEndpoint.get('copy', `${base}/copy`, {
      params: EntryRef,
      success: WorkingCopy,
      error: errors
    }),
    // The entry file's versions, 100 at a time, before `before` when given.
    HttpApiEndpoint.get('history', `${base}/history`, {
      params: EntryRef,
      query: { before: Schema.optional(Schema.NumberFromString) },
      success: Schema.Array(EntryRevision),
      error: errors
    }),
    // One version's fields; restoring it is saving them into the copy.
    HttpApiEndpoint.get('version', `${base}/version`, {
      params: EntryRef,
      query: { id: Schema.NumberFromString },
      success: EntryVersion,
      error: errors
    }),
    HttpApiEndpoint.post('preview', `${base}/preview`, {
      params: EntryRef,
      success: Preview,
      error: errors
    }),
    HttpApiEndpoint.put('save', `${base}/copy`, {
      params: EntryRef,
      payload: Schema.Struct({
        revision,
        data: Schema.Record(Schema.String, Schema.Json),
        publishedAt: Schema.NullOr(Schema.String),
        // Left out keeps the copy's; added after the API was frozen.
        unpublishAt: Schema.optionalKey(Schema.NullOr(Schema.String))
      }),
      success: WorkingCopy,
      error: errors
    }),
    // A copy that never had a file is removed whole: the answer is then null.
    HttpApiEndpoint.delete('discard', `${base}/copy`, {
      params: EntryRef,
      payload: Schema.Struct({ revision }),
      success: Schema.NullOr(WorkingCopy),
      error: errors
    }),
    HttpApiEndpoint.post('publish', `${base}/publish`, {
      params: EntryRef,
      payload: Schema.Struct({ revision }),
      success: WorkingCopy,
      error: errors
    }),
    HttpApiEndpoint.post('rebase', `${base}/copy/rebase`, {
      params: EntryRef,
      payload: Schema.Struct({ revision, sha: Schema.String }),
      success: WorkingCopy,
      error: errors
    }),
    HttpApiEndpoint.put('owner', `${base}/owner`, {
      params: EntryRef,
      payload: Schema.Struct({ revision, ownerId: Schema.NullOr(UserId) }),
      success: WorkingCopy,
      error: errors
    })
  )
  .middleware(Authentication) {}
