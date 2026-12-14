// The schema each field type's frontmatter value must match.
import { Schema } from 'effect';
import { MenuSchema } from './menu';
import type { Field, SubField } from './model';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const DATETIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Loose on purpose: one @, no spaces, a dot in the domain.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COLOR = /^#[0-9a-fA-F]{6}$/;

export const IsoDateTime = Schema.String.check(
  Schema.isPattern(DATETIME, {
    expected: 'an ISO date and time, like 2026-10-05T09:30:00Z'
  })
);

const pattern = (regex: RegExp, expected: string) =>
  Schema.String.check(Schema.isPattern(regex, { expected }));

const text = (max: number | undefined) =>
  max === undefined
    ? Schema.String
    : Schema.String.check(Schema.isMaxLength(max));

function number(field: Field & { type: 'number' }) {
  const checks = [
    Schema.isFinite(),
    ...(field.min === undefined
      ? []
      : [Schema.isGreaterThanOrEqualTo(field.min)]),
    ...(field.max === undefined ? [] : [Schema.isLessThanOrEqualTo(field.max)])
  ] as const;

  return Schema.Number.check(...checks);
}

/** A group's object: each sub-field's value under its key, required ones present. */
function group(fields: Readonly<Record<string, SubField>>) {
  const members: Record<string, Schema.Decoder<Schema.Json>> = {};

  for (const [key, field] of Object.entries(fields)) {
    const schema = valueSchema(field);

    members[key] = field.required ? schema : Schema.optionalKey(schema);
  }

  return Schema.Struct(members);
}

type Configured =
  'text' | 'textarea' | 'number' | 'select' | 'multiselect' | 'relation';

// Types whose values follow the same rule in every model.
const FIXED: Record<
  Exclude<SubField['type'], Configured | 'group'>,
  Schema.Decoder<Schema.Json>
> = {
  url: Schema.String,
  image: Schema.String,
  file: Schema.String,
  slug: pattern(SLUG, 'lowercase words joined by hyphens, like my-post'),
  email: pattern(EMAIL, 'an email address, like ada@example.com'),
  color: pattern(COLOR, 'a hex color, like #6366f1'),
  boolean: Schema.Boolean,
  date: pattern(DATE, 'a date, like 2026-10-05'),
  datetime: IsoDateTime,
  tags: Schema.Array(Schema.String),
  json: Schema.Json
};

/** The schema for a value of a type that is never the body. */
function valueSchema(field: SubField): Schema.Decoder<Schema.Json> {
  switch (field.type) {
    case 'text':
    case 'textarea':
      return text(field.max);
    case 'number':
      return number(field);
    case 'select':
      return Schema.Literals(field.options);
    case 'multiselect':
      return Schema.Array(Schema.Literals(field.options));
    case 'relation':
      return field.many ? Schema.Array(Schema.String) : Schema.String;
    case 'group':
      return group(field.fields);
    default:
      return FIXED[field.type];
  }
}

/** The schema for a field's value, or undefined for the rich-text body. */
export function fieldSchema(
  field: Field
): Schema.Decoder<Schema.Json> | undefined {
  switch (field.type) {
    case 'richtext':
      return undefined;
    case 'list':
      return Schema.Array(valueSchema(field.of));
    case 'menu':
      return MenuSchema;
    default:
      return valueSchema(field);
  }
}
