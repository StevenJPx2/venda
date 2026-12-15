import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { Redirect, RedirectNotFound } from './redirects';

/** What a collection holds; the admin picks its screens by kind. */
export const COLLECTION_KINDS = [
  'posts',
  'pages',
  'single',
  'records',
  'taxonomy',
  'sections'
] as const;

export type CollectionKind = (typeof COLLECTION_KINDS)[number];

/** Every type a collection's field can have, in the order menus offer them. */
export const FIELD_TYPES = [
  'text',
  'textarea',
  'richtext',
  'number',
  'boolean',
  'date',
  'datetime',
  'tags',
  'image',
  'file',
  'url',
  'slug',
  'email',
  'color',
  'select',
  'multiselect',
  'relation',
  'json',
  'group',
  'list',
  'menu',
  'blocks',
  'seo'
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

/** Types a group's field can have: one value each, held inside the group. */
export const SUB_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'boolean',
  'date',
  'datetime',
  'tags',
  'image',
  'file',
  'url',
  'slug',
  'email',
  'color',
  'select',
  'multiselect',
  'relation',
  'json'
] as const;

/** Types a list can repeat: a sub-field type, or a group of them. */
export const LIST_ITEM_TYPES = [
  'text',
  'textarea',
  'number',
  'boolean',
  'date',
  'datetime',
  'tags',
  'image',
  'file',
  'url',
  'slug',
  'email',
  'color',
  'select',
  'multiselect',
  'relation',
  'json',
  'group'
] as const;

const entryFields = {
  collection: Schema.String,
  slug: Schema.String,
  // The entry's page on the site, from its collection's `path`, with the
  // locale first for a translation; null when the collection has no path.
  path: Schema.NullOr(Schema.String),
  // The file's `publishedAt`, in UTC; null when the file has none.
  publishedAt: Schema.NullOr(Schema.String),
  // Field values by key; the rich-text field holds its document.
  data: Schema.Record(Schema.String, Schema.Json),
  // The rich-text body as safe HTML, for sites that do not render documents;
  // null when the entry has none.
  html: Schema.NullOr(Schema.String),
  // With `?locale=fr`: the language this entry is in. `fr` when its published
  // translation took its place, the site's default locale when there is none.
  locale: Schema.optionalKey(Schema.String)
};

/** An entry a relation points to, as `related` holds it. */
export const RelatedEntry = Schema.Struct(entryFields);

/** A published entry as sites read it: `<collection>/<slug>.md`, its date and its fields. */
export class PublicEntry extends Schema.Class<PublicEntry>(
  'venda/contract/PublicEntry'
)({
  ...entryFields,
  // With `?expand=author,tags`: the published entries each relation names, by
  // field, in the order the field lists them. `data` keeps the slugs.
  related: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Array(RelatedEntry))
  )
}) {}

/** A published entry that points to another, and the field that points. */
export class EntryReference extends Schema.Class<EntryReference>(
  'venda/contract/EntryReference'
)({
  field: Schema.String,
  entry: PublicEntry
}) {}

/** The site's own settings from `content/site.ts`; each is empty until set. */
export const SocialLink = Schema.Struct({
  label: Schema.String,
  url: Schema.String
});

export const Theme = Schema.Struct({
  /** A hex colour, like #6366f1. */
  accent: Schema.NullOr(Schema.String),
  mode: Schema.Literals(['light', 'dark', 'system'])
});

export class SiteSettings extends Schema.Class<SiteSettings>(
  'venda/contract/SiteSettings'
)({
  name: Schema.NullOr(Schema.String),
  url: Schema.NullOr(Schema.String),
  /** Screen descriptions by page id; an empty string shows none. */
  screens: Schema.Record(Schema.String, Schema.String),
  /** The languages entries are written in, the default first; empty for one language. */
  locales: Schema.Array(Schema.String),
  description: Schema.NullOr(Schema.String),
  /** A media library address. */
  logo: Schema.NullOr(Schema.String),
  social: Schema.Array(SocialLink),
  theme: Theme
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

/** `?expand` named a field that is not a relation. */
export class CannotExpand extends Schema.TaggedError<CannotExpand>()(
  'CannotExpand',
  {
    collection: Schema.String,
    field: Schema.String
  },
  { httpApiStatus: 400 }
) {}

/** `?where` named a field that is not a relation, or no term. */
export class CannotFilter extends Schema.TaggedError<CannotFilter>()(
  'CannotFilter',
  {
    collection: Schema.String,
    where: Schema.String
  },
  { httpApiStatus: 400 }
) {}

/** `?locale` named a language the site does not list in site.ts. */
export class UnknownLocale extends Schema.TaggedError<UnknownLocale>()(
  'UnknownLocale',
  { locale: Schema.String },
  { httpApiStatus: 400 }
) {}

/** A preview link that expired or never existed. */
export class PreviewNotFound extends Schema.TaggedError<PreviewNotFound>()(
  'PreviewNotFound',
  {},
  { httpApiStatus: 404 }
) {}

const collection = Schema.String;

const query = {
  // Relation fields to fill `related` for, comma-separated.
  expand: Schema.optional(Schema.String),
  // A locale from site.ts: each entry in that language where it has a
  // published translation, related entries too.
  locale: Schema.optional(Schema.String),
  // `field:slug` pairs, comma-separated: entries whose relation field holds
  // that slug (or, in a nested taxonomy, a term inside it). Lists only.
  where: Schema.optional(Schema.String)
};

const listQuery = {
  ...query,
  // At most this many entries (1 to 500); without it, at most 100.
  limit: Schema.optional(
    Schema.NumberFromString.check(
      Schema.isInt(),
      Schema.isBetween({ minimum: 1, maximum: 500 })
    )
  ),
  // "<publishedAt>|<slug>" of the last entry already received: the next
  // entries after it in the list's order. Empty date for an undated entry.
  cursor: Schema.optional(Schema.String)
};

export class ContentApi extends HttpApiGroup.make('content').add(
  HttpApiEndpoint.get('site', '/site', { success: SiteSettings }),
  HttpApiEndpoint.get('redirects', '/redirects', {
    success: Schema.Array(Redirect)
  }),
  // The redirect a site should send for a path, if any (redirects.ts).
  HttpApiEndpoint.get('redirect', '/redirects/match', {
    query: { path: Schema.String },
    success: Redirect,
    error: RedirectNotFound
  }),
  // Published entries, newest first, at most `limit` (100 by default).
  HttpApiEndpoint.get('list', '/content/:collection', {
    params: { collection },
    query: listQuery,
    success: Schema.Array(PublicEntry),
    error: [CollectionNotFound, CannotExpand, CannotFilter, UnknownLocale]
  }),
  HttpApiEndpoint.get('get', '/content/:collection/:slug', {
    params: { collection, slug: Schema.String },
    query,
    success: PublicEntry,
    error: [CollectionNotFound, EntryNotFound, CannotExpand, UnknownLocale]
  }),
  // Published entries whose relations point to this one, by collection then slug.
  HttpApiEndpoint.get('references', '/content/:collection/:slug/references', {
    params: { collection, slug: Schema.String },
    success: Schema.Array(EntryReference),
    error: CollectionNotFound
  }),
  // An entry's latest saved edits, for anyone with its preview token.
  HttpApiEndpoint.get('preview', '/preview/:token', {
    params: { token: Schema.String },
    success: PublicEntry,
    error: PreviewNotFound
  })
) {}
