// A collection's model as `content/<collection>/config.ts` declares it.
import { Result, Schema } from 'effect';

// Blocks every blocks field takes: a section placed by name, and a list of
// entries a public read fills (blocks.ts).
export const BUILT_IN_BLOCKS = new Set(['section', 'entries']);

const common = {
  label: Schema.optional(Schema.String),
  help: Schema.optional(Schema.String),
  required: Schema.optional(Schema.Boolean)
};

const field = <T extends string, F extends Schema.Struct.Fields>(
  type: T,
  fields: F
) => Schema.Struct({ type: Schema.Literal(type), ...common, ...fields });

const options = Schema.NonEmptyArray(Schema.String);

// Types with one value each, which can also sit inside a group or a list.
const PLAIN = [
  field('text', { max: Schema.optional(Schema.Int) }),
  field('textarea', { max: Schema.optional(Schema.Int) }),
  field('number', {
    min: Schema.optional(Schema.Number),
    max: Schema.optional(Schema.Number)
  }),
  field('boolean', {}),
  field('date', {}),
  field('datetime', {}),
  field('tags', {}),
  field('image', {}),
  // Any file from the media library, by its address.
  field('file', {}),
  field('url', {}),
  field('slug', {}),
  field('email', {}),
  field('color', {}),
  field('select', { options }),
  // Several of its options, as a list.
  field('multiselect', { options }),
  // The slug of an entry in another collection, or with `many`, a list of them.
  field('relation', {
    to: Schema.String,
    many: Schema.optional(Schema.Boolean)
  }),
  field('json', {})
] as const;

// Named sub-fields kept together, stored as an object.
const GroupField = field('group', {
  fields: Schema.Record(Schema.String, Schema.Union(PLAIN))
});

// A repeating value, stored as a list; a list of groups is a repeater.
const ListField = field('list', { of: Schema.Union([...PLAIN, GroupField]) });

// A block type: its label in the admin and the fields each block of it has.
const BlockType = Schema.Struct({
  label: Schema.optional(Schema.String),
  fields: Schema.Record(
    Schema.String,
    Schema.Union([...PLAIN, GroupField, ListField])
  )
});

const FieldSchema = Schema.Union([
  ...PLAIN,
  // Stored as the file's body; a collection has at most one.
  field('richtext', {}),
  GroupField,
  ListField,
  // A tree of links to entries and addresses (menu.ts).
  field('menu', {}),
  // A list of blocks, each of a type declared here or built in (blocks.ts).
  field('blocks', { blocks: Schema.Record(Schema.String, BlockType) }),
  // How search engines and shared links show the entry (fields.ts).
  field('seo', {})
]);

export type Field = typeof FieldSchema.Type;

/** A field inside a group, or a list's item. */
export type SubField = Exclude<
  Field,
  { type: 'richtext' | 'list' | 'menu' | 'blocks' | 'seo' }
>;

/** A field of a block. */
export type BlockField = SubField | typeof ListField.Type;

/** A block type a blocks field declares. */
export type BlockType = typeof BlockType.Type;

// A taxonomy's entries are terms; with a `parent` relation they nest.
export const KINDS = [
  'posts',
  'pages',
  'single',
  'records',
  'taxonomy',
  // Reusable blocks, placed by any blocks field (blocks.ts).
  'sections'
] as const;

/** A site path with `:slug` where the entry's slug goes, like `/journal/:slug`. */
const PATH_PATTERN = /^\/[\w\-./:]*$/;

const ModelInput = Schema.Struct({
  name: Schema.NonEmptyString,
  // What the collection holds, in the owner's words; the admin shows it under the name.
  description: Schema.optional(
    Schema.NonEmptyString.pipe(
      Schema.check(
        Schema.isMaxLength(300, { expected: 'at most 300 characters' })
      )
    )
  ),
  kind: Schema.Literals(KINDS),
  // Admin plugins that show this collection instead of its kind's defaults:
  // the view browses it, the editor opens an entry (docs/architecture.md).
  view: Schema.optional(Schema.NonEmptyString),
  editor: Schema.optional(Schema.NonEmptyString),
  titleField: Schema.optional(Schema.String),
  previewUrl: Schema.optional(Schema.String),
  // Where the collection's entries live on the site (docs/plans/step-7-site-structure.md).
  path: Schema.optional(
    Schema.String.check(
      Schema.isPattern(PATH_PATTERN, {
        expected: 'a path starting with /, like /journal/:slug'
      })
    )
  ),
  // Readers may comment on published entries; editors approve each first.
  comments: Schema.optional(Schema.Boolean),
  fields: Schema.Record(Schema.String, FieldSchema)
});

/** A model as `config.ts` spells it out. */
export type ModelInput = typeof ModelInput.Type;

/** A collection's model with its title and body fields resolved. */
export interface CollectionModel extends Omit<
  typeof ModelInput.Type,
  'titleField'
> {
  readonly titleField: string | undefined;
  /** The rich-text field stored as the file body, if any. */
  readonly bodyField: string | undefined;
}

const FIELD_KEY = /^[a-z][a-zA-Z0-9_]*$/;

// Frontmatter keys Venda itself uses; fields cannot take them.
export const RESERVED_KEYS = ['draft', 'publishedAt'] as const;

/** What is wrong with a group's sub-field keys, or a list's group's, if anything. */
function subFieldProblem(key: string, field: Field | undefined) {
  const group = field?.type === 'list' ? field.of : field;

  if (group?.type !== 'group') return undefined;

  const keys = Object.keys(group.fields);

  if (keys.length === 0) return `Group "${key}" needs at least one field`;

  const bad = keys.find(sub => !FIELD_KEY.test(sub));

  return bad === undefined
    ? undefined
    : `Field key "${key}.${bad}" must start with a lowercase letter and use only letters, digits and underscores`;
}

/** What a taxonomy lacks: a title for its terms, and a parent that names one term. */
function taxonomyProblem(
  input: typeof ModelInput.Type,
  titleField: string | undefined
) {
  if (input.kind !== 'taxonomy') return undefined;

  if (titleField === undefined)
    return "A taxonomy needs a text title field: its terms' names";

  const parent = input.fields.parent;
  const nests = parent?.type === 'relation' && parent.many !== true;

  return parent === undefined || nests
    ? undefined
    : "A taxonomy's parent field must be a relation to one term of the same taxonomy";
}

const BLOCK_TYPE = /^[a-z][a-z0-9-]*$/;

/** What is wrong with a blocks field's types, or a sections collection's lack of one. */
function blocksProblem(input: typeof ModelInput.Type) {
  if (input.kind === 'sections' && input.fields.blocks?.type !== 'blocks')
    return 'A sections collection needs a blocks field named blocks';

  for (const [key, field] of Object.entries(input.fields)) {
    if (field.type !== 'blocks') continue;

    const types = Object.entries(field.blocks);
    const bad = types.find(
      ([type]) => !BLOCK_TYPE.test(type) || BUILT_IN_BLOCKS.has(type)
    );

    if (bad !== undefined)
      return `Block type "${key}.${bad[0]}" must be lowercase words joined by hyphens, and not section or entries`;

    const badField = types
      .flatMap(([type, block]) =>
        Object.keys(block.fields).map(sub => `${type}.${sub}`)
      )
      .find(
        path =>
          !FIELD_KEY.test(path.split('.')[1] ?? '') || path.endsWith('.type')
      );

    if (badField !== undefined)
      return `Block field "${key}.${badField}" must start with a lowercase letter, use only letters, digits and underscores, and not be type`;
  }

  return undefined;
}

/** A path needs :slug unless the collection has one entry. */
const pathProblem = (input: typeof ModelInput.Type) =>
  input.path === undefined ||
  input.kind === 'single' ||
  input.path.includes(':slug')
    ? undefined
    : `path "${input.path}" needs :slug where the entry's slug goes`;

/** Rules that span fields, applied after the shapes decode. */
export function resolveModel(
  input: typeof ModelInput.Type
): Result.Result<CollectionModel, string> {
  const keys = Object.keys(input.fields);
  const badKey = keys.find(key => !FIELD_KEY.test(key));

  if (badKey !== undefined)
    return Result.fail(
      `Field key "${badKey}" must start with a lowercase letter and use only letters, digits and underscores`
    );

  const subProblem = keys
    .map(key => subFieldProblem(key, input.fields[key]))
    .find(problem => problem !== undefined);

  if (subProblem !== undefined) return Result.fail(subProblem);

  const reserved = keys.find(key => RESERVED_KEYS.some(name => name === key));

  if (reserved !== undefined)
    return Result.fail(
      `"${reserved}" is reserved by Venda and cannot be a field`
    );

  const bodies = keys.filter(key => input.fields[key]?.type === 'richtext');

  if (bodies.length > 1)
    return Result.fail(
      `Only one richtext field is allowed (found ${bodies.join(', ')}); it becomes the file body`
    );

  const titleField =
    input.titleField ??
    (input.fields.title?.type === 'text' ? 'title' : undefined);

  if (titleField !== undefined && input.fields[titleField]?.type !== 'text')
    return Result.fail(`titleField "${titleField}" must name a text field`);

  const problem =
    taxonomyProblem(input, titleField) ??
    pathProblem(input) ??
    blocksProblem(input);

  if (problem !== undefined) return Result.fail(problem);

  if (
    (input.kind === 'posts' || input.kind === 'pages') &&
    (titleField === undefined || bodies.length === 0)
  ) {
    return Result.fail(
      `A ${input.kind} collection needs a text title field and a richtext body field`
    );
  }

  return Result.succeed({ ...input, titleField, bodyField: bodies[0] });
}

export const decodeModelInput = Schema.decodeUnknownResult(ModelInput);
