// Settings → Collections: administrators change a collection's model, and
// every entry that holds the changed fields, in one write
// (docs/plans/slice-6-model-editor.md).
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { Authentication, Forbidden } from './auth';
import { COLLECTION_KINDS, CollectionNotFound } from './content';
import {
  Conflict,
  ContentTooLarge,
  InvalidContent,
  WriteBusy
} from './content-write';

/** A model as `config.ts` spells it out: name, kind, fields and the rest. */
const Model = Schema.Record(Schema.String, Schema.Json);

export class ModelDocument extends Schema.Class<ModelDocument>(
  'venda/ModelDocument'
)({
  model: Model,
  /** The SHA of `<collection>/config.ts` this was read at. */
  sha: Schema.String,
  /** Saving prints the file again, which drops its comments. */
  hasComments: Schema.Boolean,
  /** Entry files, saved edits and entries in Trash. */
  entries: Schema.Int,
  saved: Schema.Int,
  trashed: Schema.Int
}) {}

/** An entry that would not fit the new model, and why. */
export const Unfit = Schema.Struct({
  path: Schema.String,
  message: Schema.String
});

/** What a model change rewrites; `sha` is null for a preview. */
export class ModelChange extends Schema.Class<ModelChange>('venda/ModelChange')(
  {
    sha: Schema.NullOr(Schema.String),
    /** Entry files rewritten. */
    entries: Schema.Array(Schema.String),
    /** Saved edits and entries in Trash rewritten. */
    saved: Schema.Int,
    trashed: Schema.Int,
    /** Entries that would not fit; a save with any is refused. */
    refused: Schema.Array(Unfit)
  }
) {}

export class EntriesDoNotFit extends Schema.TaggedError<EntriesDoNotFit>()(
  'EntriesDoNotFit',
  { entries: Schema.Array(Unfit) },
  { httpApiStatus: 422 }
) {}

/** A change that touches more entries than one write can; the CLI can make it. */
export class ModelChangeTooLarge extends Schema.TaggedError<ModelChangeTooLarge>()(
  'ModelChangeTooLarge',
  { entries: Schema.Int, limit: Schema.Int },
  { httpApiStatus: 413 }
) {}

export class CollectionNotEmpty extends Schema.TaggedError<CollectionNotEmpty>()(
  'CollectionNotEmpty',
  { collection: Schema.String },
  { httpApiStatus: 409 }
) {}

const params = { collection: Schema.String };

export class ModelsApi extends HttpApiGroup.make('models')
  .add(
    HttpApiEndpoint.get('get', '/admin/models/:collection', {
      params,
      success: ModelDocument,
      error: [Forbidden, CollectionNotFound, InvalidContent]
    }),
    HttpApiEndpoint.put('save', '/admin/models/:collection', {
      params,
      payload: Schema.Struct({
        model: Model,
        baseSha: Schema.String,
        /** Old field key to new; any other field missing from the model is removed. */
        renames: Schema.Record(Schema.String, Schema.String),
        preview: Schema.Boolean
      }),
      success: ModelChange,
      error: [
        Forbidden,
        CollectionNotFound,
        Conflict,
        InvalidContent,
        EntriesDoNotFit,
        ModelChangeTooLarge,
        ContentTooLarge,
        WriteBusy
      ]
    }),
    HttpApiEndpoint.post('create', '/admin/models', {
      payload: Schema.Struct({
        folder: Schema.String,
        name: Schema.String,
        kind: Schema.Literals(COLLECTION_KINDS)
      }),
      success: ModelDocument,
      error: [
        Forbidden,
        CollectionNotFound,
        Conflict,
        InvalidContent,
        ContentTooLarge,
        WriteBusy
      ]
    }),
    HttpApiEndpoint.delete('delete', '/admin/models/:collection', {
      params,
      payload: Schema.Struct({ baseSha: Schema.String }),
      success: Schema.Null,
      error: [
        Forbidden,
        CollectionNotFound,
        Conflict,
        InvalidContent,
        CollectionNotEmpty,
        ContentTooLarge,
        WriteBusy
      ]
    })
  )
  .middleware(Authentication) {}
