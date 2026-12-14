import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { Authentication } from './auth';
import { COLLECTION_KINDS, CollectionNotFound, EntryNotFound } from './content';

/** A field as JSON carries it; a list's item and a group's fields nest. */
export interface CollectionFieldJson {
  readonly key: string;
  readonly type: string;
  readonly label: string | null;
  readonly help: string | null;
  readonly required: boolean;
  readonly options: ReadonlyArray<string> | null;
  readonly min: number | null;
  readonly max: number | null;
  readonly to: string | null;
  readonly many: boolean;
  readonly items: CollectionFieldJson | null;
  readonly fields: ReadonlyArray<CollectionFieldJson> | null;
  readonly blocks: ReadonlyArray<{
    readonly type: string;
    readonly label: string;
    readonly fields: ReadonlyArray<CollectionFieldJson>;
  }> | null;
}

const nested = Schema.suspend(
  (): Schema.Codec<CollectionField, CollectionFieldJson> => CollectionField
);

/** One field of a collection's model, as the admin lays it out. */
export class CollectionField extends Schema.Class<CollectionField>(
  'venda/contract/CollectionField'
)({
  key: Schema.String,
  type: Schema.String,
  label: Schema.NullOr(Schema.String),
  help: Schema.NullOr(Schema.String),
  required: Schema.Boolean,
  /** A select or multiselect field's choices. */
  options: Schema.NullOr(Schema.Array(Schema.String)),
  /** Bounds: a number's value, or a text's length. */
  min: Schema.NullOr(Schema.Number),
  max: Schema.NullOr(Schema.Number),
  /** The collection a relation points to. */
  to: Schema.NullOr(Schema.String),
  /** A relation to several entries, kept as a list of slugs. */
  many: Schema.Boolean,
  /** What a list repeats; its key is empty. */
  items: Schema.NullOr(nested),
  /** A group's fields. */
  fields: Schema.NullOr(Schema.Array(nested)),
  /** A blocks field's types, the built-in section and entries last. */
  blocks: Schema.NullOr(
    Schema.Array(
      Schema.Struct({
        type: Schema.String,
        label: Schema.String,
        fields: Schema.Array(nested)
      })
    )
  )
}) {}

export class CollectionSummary extends Schema.Class<CollectionSummary>(
  'venda/contract/CollectionSummary'
)({
  slug: Schema.String,
  name: Schema.String,
  /** The collection's own description from its config.ts, if it has one. */
  description: Schema.NullOr(Schema.String),
  kind: Schema.Literals(COLLECTION_KINDS),
  /** Admin plugins the collection names instead of its kind's defaults. */
  view: Schema.NullOr(Schema.String),
  editor: Schema.NullOr(Schema.String),
  titleField: Schema.NullOr(Schema.String),
  bodyField: Schema.NullOr(Schema.String),
  /** The site's address for a preview, with {slug} and {token} in it. */
  previewUrl: Schema.NullOr(Schema.String),
  /** Where its entries live on the site, with :slug; null for none. */
  path: Schema.NullOr(Schema.String),
  /** The model's fields in config.ts order. */
  fields: Schema.Array(CollectionField)
}) {}

export class IndexedEntry extends Schema.Class<IndexedEntry>(
  'venda/contract/IndexedEntry'
)({
  collection: Schema.String,
  slug: Schema.String,
  /** `ended`: its unpublish date has passed. */
  state: Schema.Literals(['published', 'draft', 'future', 'ended']),
  /** Unpublished work in the admin: none, changes to the file, or a new entry with no file yet. */
  copy: Schema.Literals(['none', 'changes', 'new']),
  publishedAt: Schema.NullOr(Schema.String),
  unpublishAt: Schema.NullOr(Schema.String),
  data: Schema.Record(Schema.String, Schema.Json)
}) {}

/** An entry whose relation points to another, as the admin lists it, drafts included. */
export class IndexedReference extends Schema.Class<IndexedReference>(
  'venda/contract/IndexedReference'
)({
  field: Schema.String,
  entry: IndexedEntry
}) {}

export const SEARCH_LIMIT = 20;

export class EntryPage extends Schema.Class<EntryPage>(
  'venda/contract/EntryPage'
)({
  items: Schema.Array(IndexedEntry),
  nextCursor: Schema.NullOr(Schema.String)
}) {}

export class ContentProblem extends Schema.Class<ContentProblem>(
  'venda/contract/ContentProblem'
)({
  path: Schema.String,
  message: Schema.String,
  line: Schema.NullOr(Schema.Number)
}) {}

export class AdminContentApi extends HttpApiGroup.make('adminContent')
  .add(
    HttpApiEndpoint.get('collections', '/admin/collections', {
      success: Schema.Array(CollectionSummary)
    })
  )
  .add(
    HttpApiEndpoint.get('entries', '/admin/collections/:collection/entries', {
      params: { collection: Schema.String },
      query: {
        cursor: Schema.optional(Schema.String),
        q: Schema.optional(Schema.String)
      },
      success: EntryPage,
      error: CollectionNotFound
    })
  )
  .add(
    // Every collection at once, at most SEARCH_LIMIT hits.
    HttpApiEndpoint.get('search', '/admin/search', {
      query: { q: Schema.String },
      success: Schema.Array(IndexedEntry)
    })
  )
  .add(
    HttpApiEndpoint.get('problems', '/admin/content-problems', {
      success: Schema.Array(ContentProblem)
    })
  )
  .add(
    HttpApiEndpoint.get(
      'entry',
      '/admin/collections/:collection/entries/:slug',
      {
        params: { collection: Schema.String, slug: Schema.String },
        success: IndexedEntry,
        error: [CollectionNotFound, EntryNotFound]
      }
    )
  )
  .add(
    HttpApiEndpoint.get(
      'references',
      '/admin/collections/:collection/entries/:slug/references',
      {
        params: { collection: Schema.String, slug: Schema.String },
        success: Schema.Array(IndexedReference),
        error: CollectionNotFound
      }
    )
  )
  .middleware(Authentication) {}
