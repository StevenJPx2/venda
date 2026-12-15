// The schema each field type's frontmatter value must match.
import { DateTime, Option, Schema } from 'effect';
import { MenuSchema } from './menu';
import type { BlockField, BlockType, Field, SubField } from './model';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const leap = (year: number) =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

const daysIn = (year: number, month: number) =>
  [31, leap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];

/**
 * A real calendar date and time, not just the right digits: month 13,
 * February 30, hour 25 and an offset past +14:00 do not exist. The date
 * must also parse as one instant.
 */
const realParts = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  offsetHour: number,
  offsetMinute: number
) => {
  const ranges: ReadonlyArray<readonly [number, number, number]> = [
    [month, 1, 12],
    [day, 1, daysIn(year, month) ?? 0],
    [hour, 0, 23],
    [minute, 0, 59],
    [second, 0, 59],
    [offsetHour, 0, 14],
    [offsetMinute, 0, 59]
  ];

  return (
    ranges.every(([value, low, high]) => value >= low && value <= high) &&
    (offsetHour < 14 || offsetMinute === 0)
  );
};

const isRealDateTime = (value: string) => {
  const parts = DATETIME.exec(value);

  if (!parts) return false;

  const [, year, month, day, hour, minute, second, offH, offM] = parts;
  const numbers = [year, month, day, hour, minute, second, offH, offM].map(
    part => (part === undefined ? 0 : Number(part))
  );
  const [y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0, oh = 0, om = 0] = numbers;

  return (
    realParts(y, mo, d, h, mi, s, oh, om) && Option.isSome(DateTime.make(value))
  );
};

const isRealDay = (value: string) => {
  const parts = DAY.exec(value);

  if (!parts) return false;

  const [, year, month, day] = parts;

  return realParts(Number(year), Number(month), Number(day), 0, 0, 0, 0, 0);
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Loose on purpose: one @, no spaces, a dot in the domain.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COLOR = /^#[0-9a-fA-F]{6}$/;

export const IsoDateTime = Schema.String.check(
  Schema.isPattern(DATETIME, {
    expected: 'an ISO date and time, like 2026-10-05T09:30:00Z'
  }),
  Schema.makeFilter(value =>
    isRealDateTime(value)
      ? undefined
      : 'not a real date and time, like 2026-10-05T09:30:00Z'
  )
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

/** Each field's value schema under its key; optional unless required. */
function members(fields: Readonly<Record<string, BlockField>>) {
  const each: Record<string, Schema.Decoder<Schema.Json>> = {};

  for (const [key, field] of Object.entries(fields)) {
    const schema =
      field.type === 'list'
        ? Schema.Array(valueSchema(field.of))
        : valueSchema(field);

    each[key] = field.required ? schema : Schema.optionalKey(schema);
  }

  return each;
}

/** A group's object: each sub-field's value under its key, required ones present. */
const group = (fields: Readonly<Record<string, SubField>>) =>
  Schema.Struct(members(fields));

const SECTION = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** An seo field's value: what search engines and shared links show. */
const Seo = Schema.Struct({
  title: Schema.optionalKey(text(200)),
  description: Schema.optionalKey(text(500)),
  image: Schema.optionalKey(Schema.String),
  canonical: Schema.optionalKey(
    pattern(/^https?:\/\/\S+$/, 'an http or https address')
  ),
  noindex: Schema.optionalKey(Schema.Boolean)
});

/** Entries a widget lists at most. */
export const WIDGET_MAX = 20;

// Blocks every blocks field takes, as BUILT_IN_BLOCKS in model.ts names them.
const BUILT_IN = [
  Schema.Struct({
    type: Schema.Literal('section'),
    section: pattern(SECTION, 'a section, like sections/footer-cta')
  }),
  Schema.Struct({
    type: Schema.Literal('entries'),
    collection: pattern(SLUG, 'a collection, like journal'),
    count: Schema.optionalKey(
      Schema.Int.check(
        Schema.isGreaterThanOrEqualTo(1),
        Schema.isLessThanOrEqualTo(WIDGET_MAX)
      )
    ),
    where: Schema.optionalKey(Schema.String)
  })
];

/** A blocks field's list: each block one of its types, or a built-in one. */
const blocks = (types: Readonly<Record<string, BlockType>>) =>
  Schema.Array(
    Schema.Union([
      ...Object.entries(types).map(([type, block]) =>
        Schema.Struct({ type: Schema.Literal(type), ...members(block.fields) })
      ),
      ...BUILT_IN
    ])
  );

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
  date: Schema.String.check(
    Schema.isPattern(DATE, { expected: 'a date, like 2026-10-05' }),
    Schema.makeFilter(value =>
      isRealDay(value) ? undefined : 'not a real date, like 2026-10-05'
    )
  ),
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
    case 'blocks':
      return blocks(field.blocks);
    case 'seo':
      return Seo;
    default:
      return valueSchema(field);
  }
}
