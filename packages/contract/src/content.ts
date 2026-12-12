import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';

/** A published entry as sites read it: `<collection>/<slug>.md`, its date and its fields. */
export class PublicEntry extends Schema.Class<PublicEntry>(
  'venda/contract/PublicEntry'
)({
  collection: Schema.String,
  slug: Schema.String,
  // The file's `publishedAt`, in UTC; null when the file has none.
  publishedAt: Schema.NullOr(Schema.String),
  // Field values by key; the rich-text field holds its document.
  data: Schema.Record(Schema.String, Schema.Json),
  // The rich-text body as safe HTML, for sites that do not render documents;
  // null when the entry has none.
  html: Schema.NullOr(Schema.String)
}) {}

/** The site's own settings from `content/site.ts`; each is empty until set. */
export class SiteSettings extends Schema.Class<SiteSettings>(
  'venda/contract/SiteSettings'
)({
  name: Schema.NullOr(Schema.String),
  url: Schema.NullOr(Schema.String),
  /** Screen descriptions by page id; an empty string shows none. */
  screens: Schema.Record(Schema.String, Schema.String)
}) {}

export class CollectionNotFound extends Schema.TaggedError<CollectionNotFound>()(
  'CollectionNotFound',
  {
    collection: Schema.String
  },
  { httpApiStatus: 404 }
) {}

export class EntryNotFound extends Schema.TaggedError<EntryNotFound>()(
  'EntryNotFound',
  {
    collection: Schema.String,
    slug: Schema.String
  },
  { httpApiStatus: 404 }
) {}

/** A preview link that expired or never existed. */
export class PreviewNotFound extends Schema.TaggedError<PreviewNotFound>()(
  'PreviewNotFound',
  {},
  { httpApiStatus: 404 }
) {}

const collection = Schema.String;

export class ContentApi extends HttpApiGroup.make('content').add(
  HttpApiEndpoint.get('site', '/site', { success: SiteSettings }),
  // Published entries, newest first.
  HttpApiEndpoint.get('list', '/content/:collection', {
    params: { collection },
    success: Schema.Array(PublicEntry),
    error: CollectionNotFound
  }),
  HttpApiEndpoint.get('get', '/content/:collection/:slug', {
    params: { collection, slug: Schema.String },
    success: PublicEntry,
    error: [CollectionNotFound, EntryNotFound]
  }),
  // An entry's latest saved edits, for anyone with its preview token.
  HttpApiEndpoint.get('preview', '/preview/:token', {
    params: { token: Schema.String },
    success: PublicEntry,
    error: PreviewNotFound
  })
) {}
