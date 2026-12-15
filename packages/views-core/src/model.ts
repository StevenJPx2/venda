// Settings → Collections edits a collection's model as a draft: its own
// settings and a list of fields, each remembering the key it was saved under
// so a changed key is sent as a rename (docs/plans/slice-6-model-editor.md).
import {
  checkModel,
  type Field,
  type Json,
  type ModelInput
} from '@venda/content';
import type { AdminText } from '@venda/admin';
import type { ModelChange, ModelDocument } from '@venda/contract';
import { Result, Schema } from 'effect';

export type FieldType = Field['type'];

export type Kind = ModelInput['kind'];

const KINDS: ReadonlyArray<Kind> = [
  'posts',
  'pages',
  'single',
  'records',
  'taxonomy',
  'sections'
];

/** The kinds a collection can have, for a select. */
export const kindItems = (t: AdminText['t']) =>
  KINDS.map(value => ({ label: t(`settings.kinds.${value}`), value }));

const FIELD_TYPES: ReadonlyArray<FieldType> = [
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
];

const NOT_INSIDE = new Set<FieldType>([
  'richtext',
  'group',
  'list',
  'menu',
  'blocks',
  'seo'
]);

const itemsOf = (types: ReadonlyArray<FieldType>, t: AdminText['t']) =>
  types.map(value => ({ label: t(`settings.types.${value}`), value }));

/** Every type a field can have. */
export const typeItems = (t: AdminText['t']) => itemsOf(FIELD_TYPES, t);

/** Types a group's field can have. */
export const subTypeItems = (t: AdminText['t']) =>
  itemsOf(
    FIELD_TYPES.filter(type => !NOT_INSIDE.has(type)),
    t
  );

/** Types a list can repeat: a group makes each item a row of fields. */
export const itemTypeItems = (t: AdminText['t']) =>
  itemsOf(
    FIELD_TYPES.filter(type => type === 'group' || !NOT_INSIDE.has(type)),
    t
  );

/** The item a select handed back, if it is one of those it was given. */
export const picked = <V extends string>(
  items: ReadonlyArray<{ value: V }>,
  value: string
) => items.find(item => item.value === value)?.value;

export const typeLabel = (type: FieldType, t: AdminText['t']) =>
  FIELD_TYPES.includes(type) ? t(`settings.types.${type}`) : type;

export interface FieldDraft {
  readonly id: number;
  /** The key it was saved under; null for a field not saved yet. */
  readonly from: string | null;
  readonly key: string;
  readonly type: FieldType;
  readonly label: string;
  readonly help: string;
  readonly required: boolean;
  /** Typed as text; blank leaves the limit out. */
  readonly min: string;
  readonly max: string;
  /** A choice's options, one per line. */
  readonly options: string;
  /** The collection a relation points to. */
  readonly to: string;
  /** A relation to several entries. */
  readonly many: boolean;
  /**
   * What a list repeats. The list's limits, options, collection and fields
   * above are its item's.
   */
  readonly of: FieldType;
  /** A group's fields, or the fields of a list's group. */
  readonly fields: ReadonlyArray<FieldDraft>;
  /** A blocks field's types, as config.ts declares them. */
  readonly blocks: ReadonlyArray<BlockDraft>;
}

export interface BlockDraft {
  readonly type: string;
  readonly block: Json;
}

export interface ModelDraft {
  readonly name: string;
  readonly description: string;
  readonly kind: Kind;
  /** Blank: the `title` text field, if there is one. */
  readonly titleField: string;
  /** Blank: the kind's default. */
  readonly view: string;
  readonly editor: string;
  readonly previewUrl: string;
  readonly path: string;
  readonly comments: boolean;
  readonly fields: ReadonlyArray<FieldDraft>;
}

let nextId = 0;

const toJson = Schema.decodeUnknownSync(Schema.Json);

const limit = (value: number | undefined) =>
  value === undefined ? '' : String(value);

/** A type's own settings as the draft types them. */
const settingsDraft = (field: Field) => ({
  min: limit('min' in field ? field.min : undefined),
  max: limit('max' in field ? field.max : undefined),
  options: 'options' in field ? field.options.join('\n') : '',
  to: 'to' in field ? field.to : '',
  many: 'many' in field && field.many === true,
  fields: subDrafts(field),
  blocks:
    field.type === 'blocks'
      ? Object.entries(field.blocks).map(([type, block]) => ({
          type,
          block: toJson(block)
        }))
      : []
});

function fieldDraft(key: string | null, field: Field): FieldDraft {
  nextId += 1;

  return {
    id: nextId,
    from: key,
    key: key ?? '',
    type: field.type,
    label: field.label ?? '',
    help: field.help ?? '',
    required: field.required ?? false,
    // A list's settings are its item's.
    ...(field.type === 'list'
      ? { ...settingsDraft(field.of), of: field.of.type }
      : { ...settingsDraft(field), of: 'text' })
  };
}

const subDrafts = (field: Field): FieldDraft[] =>
  field.type === 'group'
    ? Object.entries(field.fields).map(([key, sub]) => fieldDraft(key, sub))
    : [];

export const newField = (): FieldDraft => fieldDraft(null, { type: 'text' });

/** The draft a loaded model starts, or why config.ts cannot be edited here. */
export function loadedDraft(document: ModelDocument) {
  const read = draftOf(document);

  return Result.match(read, {
    onFailure: unreadable => ({ draft: undefined, fields: [], unreadable }),
    onSuccess: draft => ({ draft, fields: draft.fields, unreadable: '' })
  });
}

/** A saved model as a draft, or why it cannot be read. */
const draftOf = (document: ModelDocument): Result.Result<ModelDraft, string> =>
  Result.map(checkModel(document.model), ({ input }) => ({
    name: input.name,
    description: input.description ?? '',
    kind: input.kind,
    titleField: input.titleField ?? '',
    view: input.view ?? '',
    editor: input.editor ?? '',
    previewUrl: input.previewUrl ?? '',
    path: input.path ?? '',
    comments: input.comments === true,
    fields: Object.entries(input.fields).map(([key, field]) =>
      fieldDraft(key, field)
    )
  }));

const trimmed = (value: string) => value.trim() || undefined;

const numberOf = (value: string) =>
  value.trim() && Number.isFinite(Number(value)) ? Number(value) : undefined;

/** An object with each present value; those left undefined are left out. */
function present(values: ReadonlyArray<readonly [string, Json | undefined]>) {
  const json: Record<string, Json> = {};

  for (const [key, value] of values) if (value !== undefined) json[key] = value;

  return json;
}

const LIMITED = new Set<FieldType>(['text', 'textarea', 'number']);

const CHOICES = new Set<FieldType>(['select', 'multiselect']);

/** The settings of a field of `type`: its limits, options, collection or fields. */
function settingsJson(field: FieldDraft, type: FieldType) {
  const options = field.options
    .split('\n')
    .map(option => option.trim())
    .filter(Boolean);

  return [
    ['min', type === 'number' ? numberOf(field.min) : undefined],
    ['max', LIMITED.has(type) ? numberOf(field.max) : undefined],
    ['options', CHOICES.has(type) ? options : undefined],
    ['to', type === 'relation' ? field.to.trim() : undefined],
    ['many', type === 'relation' && field.many ? true : undefined],
    [
      'fields',
      type === 'group'
        ? Object.fromEntries(
            field.fields.map(sub => [sub.key.trim(), fieldJson(sub)])
          )
        : undefined
    ],
    [
      'blocks',
      type === 'blocks'
        ? Object.fromEntries(field.blocks.map(each => [each.type, each.block]))
        : undefined
    ]
  ] as const;
}

function fieldJson(field: FieldDraft): Record<string, Json> {
  const words = [
    ['type', field.type],
    ['label', trimmed(field.label)],
    ['help', trimmed(field.help)],
    ['required', field.required || undefined]
  ] as const;

  return field.type === 'list'
    ? present([
        ...words,
        ['of', present([['type', field.of], ...settingsJson(field, field.of)])]
      ])
    : present([...words, ...settingsJson(field, field.type)]);
}

/** The model as `config.ts` will spell it out. */
export const modelJson = (draft: ModelDraft) =>
  present([
    ['name', draft.name.trim()],
    ['description', trimmed(draft.description)],
    ['kind', draft.kind],
    ['view', trimmed(draft.view)],
    ['editor', trimmed(draft.editor)],
    ['titleField', trimmed(draft.titleField)],
    ['previewUrl', trimmed(draft.previewUrl)],
    ['path', trimmed(draft.path)],
    ['comments', draft.comments || undefined],
    [
      'fields',
      Object.fromEntries(
        draft.fields.map(field => [field.key.trim(), fieldJson(field)])
      )
    ]
  ]);

/** Old key → new key for each saved field whose key changed. */
export const renamesOf = (draft: ModelDraft): Record<string, string> =>
  Object.fromEntries(
    draft.fields.flatMap(field =>
      field.from !== null && field.from !== field.key.trim()
        ? [[field.from, field.key.trim()]]
        : []
    )
  );

/** What is wrong with a list of fields' keys, if anything. */
export function keysProblem(
  fields: ReadonlyArray<FieldDraft>,
  t: AdminText['t']
) {
  const keys = fields.map(field => field.key.trim());
  const twice = keys.find((key, index) => keys.indexOf(key) !== index);

  if (keys.includes('')) return t('settings.model.no-key');
  if (twice !== undefined) return t('settings.model.key-twice', { key: twice });

  return undefined;
}

/** What is wrong with the draft before the server reads it, if anything. */
export function draftProblem(
  draft: ModelDraft,
  t: AdminText['t']
): string | undefined {
  const problem =
    keysProblem(draft.fields, t) ??
    draft.fields
      .map(field => keysProblem(field.fields, t))
      .find(each => each !== undefined);

  if (problem !== undefined) return problem;

  const checked = checkModel(modelJson(draft));

  return Result.isFailure(checked) ? checked.failure : undefined;
}

/** Moves the item at `from` to `to`; out of range changes nothing. */
export function moved<T>(items: ReadonlyArray<T>, from: number, to: number) {
  const item = items[from];

  if (item === undefined || to < 0 || to >= items.length) return [...items];

  const rest = items.filter((_, index) => index !== from);

  return [...rest.slice(0, to), item, ...rest.slice(to)];
}

/** What a save will do, in plain words, from its preview. */
export function reviewLines(
  change: ModelChange,
  document: ModelDocument,
  saved: ReadonlyArray<FieldDraft>,
  draft: ModelDraft,
  { t, tn }: Pick<AdminText, 't' | 'tn'>
): string[] {
  const kept = new Set(draft.fields.map(field => field.from));
  const removed = saved.filter(field => !kept.has(field.from));
  const renamed = Object.entries(renamesOf(draft));

  return [
    ...renamed.map(([from, to]) => t('settings.review.renames', { from, to })),
    ...removed.map(field =>
      t(
        field.type === 'richtext'
          ? 'settings.review.removes-body'
          : 'settings.review.removes',
        { key: field.from ?? '' }
      )
    ),
    change.entries.length
      ? tn('settings.review.writes', change.entries.length)
      : t('settings.review.writes-none'),
    ...(change.saved ? [tn('settings.review.moves-saved', change.saved)] : []),
    ...(change.trashed ? [tn('settings.review.trashed', change.trashed)] : []),
    ...(document.hasComments ? [t('settings.review.comments')] : [])
  ];
}
