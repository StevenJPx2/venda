import { holds, matching, maybe, oneOf, record } from '@venda/testing';
import { Arbitrary, Effect, Result, Schema } from 'effect';
import { expect, it } from 'vitest';
import { KINDS, readCollectionConfig, RESERVED_KEYS, type Field } from '../src';

const PATH = 'content/blog/config.ts';

const read = (source: string) =>
  Effect.runSync(Effect.result(readCollectionConfig(PATH, source)));

const source = (input: Input, before = '') =>
  `import { defineCollection } from 'venda';\n${before}\nexport default defineCollection(${JSON.stringify(input, null, 2)});\n`;

const field: Arbitrary.Arbitrary<Field> = Arbitrary.flatMap(
  oneOf([
    'text',
    'textarea',
    'richtext',
    'number',
    'boolean',
    'select',
    'tags',
    'json'
  ]),
  type => {
    switch (type) {
      case 'select':
        return Arbitrary.Constant<Field>({ type, options: ['a', 'b'] });
      case 'number':
        return Arbitrary.Constant<Field>({ type, min: -1, max: 9 });
      case 'text':
        return Arbitrary.Constant<Field>({ type, max: 40, required: true });
      default:
        return Arbitrary.Constant<Field>({ type });
    }
  }
);

const KEY = /^[a-z][a-zA-Z0-9_]*$/;

const input = Arbitrary.all({
  name: matching(/^(?:[A-Z][a-z ]{0,10})?$/),
  description: maybe(
    Arbitrary.map(oneOf([0, 1, 300, 301]), length => 'd'.repeat(length))
  ),
  kind: oneOf(KINDS),
  titleField: maybe(oneOf(['title', 'name', 'body'])),
  fields: record(
    oneOf([
      'title',
      'name',
      'body',
      'intro',
      'draft',
      'publishedAt',
      'Bad Key',
      '9lives',
      'ok_2'
    ]),
    field,
    6
  )
});

type Input = typeof input extends Arbitrary.Arbitrary<infer A> ? A : never;

const goodKey = (key: string) =>
  KEY.test(key) && !RESERVED_KEYS.some(reserved => reserved === key);

const goodDescription = (description: string | undefined) =>
  description === undefined ||
  (description !== '' && description.length <= 300);

/** The title field the model names, or the `title` text field it falls back to. */
const titleOf = ({ titleField, fields }: Input) =>
  titleField ?? (fields.title?.type === 'text' ? 'title' : undefined);

const taxonomyAllowed = (model: Input, title: string | undefined) => {
  if (model.kind !== 'taxonomy') return true;

  const parent = model.fields.parent;

  return (
    title !== undefined &&
    (parent === undefined ||
      (parent.type === 'relation' && parent.many !== true))
  );
};

const sectionsAllowed = (model: Input) =>
  model.kind !== 'sections' || model.fields.blocks?.type === 'blocks';

/** The model's own rules, as the format documents them. */
function allowed(model: Input): boolean {
  const { fields } = model;
  const keys = Object.keys(fields);
  const bodies = keys.filter(key => fields[key]?.type === 'richtext').length;
  const title = titleOf(model);
  const writing = model.kind === 'posts' || model.kind === 'pages';

  return [
    model.name !== '',
    goodDescription(model.description),
    keys.every(goodKey),
    bodies <= 1,
    title === undefined || fields[title]?.type === 'text',
    !writing || (title !== undefined && bodies === 1),
    taxonomyAllowed(model, title),
    sectionsAllowed(model)
  ].every(Boolean);
}

it('accepts exactly the models that follow its rules', () => {
  holds(input, each => {
    const result = read(source(each));

    expect(Result.isSuccess(result)).toBe(allowed(each));

    if (Result.isFailure(result)) {
      // The object defineCollection is given opens on line 3.
      expect(result.failure).toMatchObject({ path: PATH, line: 3 });
      expect(result.failure.message).not.toBe('');
    }
  });
});

const fieldsFor = (
  kind: Input['kind'],
  others: Readonly<Record<string, Field>>,
  title: boolean,
  body: boolean
): Map<string, Field> => {
  const fields = new Map<string, Field>(Object.entries(others));
  const needs = kind === 'posts' || kind === 'pages';

  if (title || needs || kind === 'taxonomy')
    fields.set('title', { type: 'text' });
  if (body || needs) fields.set('body', { type: 'richtext' });
  if (kind === 'sections') fields.set('blocks', { type: 'blocks', blocks: {} });

  return fields;
};

/** Models built to follow the rules: posts and pages get a title and a body. */
const valid: Arbitrary.Arbitrary<Input> = Arbitrary.map(
  Arbitrary.all({
    name: matching(/^[A-Z][a-z ]{0,10}$/),
    description: maybe(
      Arbitrary.map(oneOf([1, 300]), length => 'd'.repeat(length))
    ),
    kind: oneOf(KINDS),
    others: record(
      oneOf(['name', 'intro', 'ok_2']),
      Arbitrary.filter(field, each => each.type !== 'richtext')
    ),
    title: Arbitrary.schema(Schema.Boolean),
    body: Arbitrary.schema(Schema.Boolean),
    named: Arbitrary.schema(Schema.Boolean)
  }),
  ({ others, title, body, named, ...rest }) => {
    const fields = fieldsFor(rest.kind, others, title, body);

    return {
      ...rest,
      titleField: named && fields.has('title') ? 'title' : undefined,
      fields: Object.fromEntries(fields)
    };
  }
);

it('reads an accepted model as it was written, with its title and body fields', () => {
  holds(valid, each => {
    expect(allowed(each)).toBe(true);

    const model = Result.getOrThrow(read(source(each)));
    const bodies = Object.keys(each.fields).filter(
      key => each.fields[key]?.type === 'richtext'
    );

    expect(model.fields).toEqual(each.fields);
    expect(model.kind).toBe(each.kind);
    expect(model.name).toBe(each.name);
    expect(model.bodyField).toBe(bodies[0]);
    expect(model.titleField).toBe(
      each.titleField ??
        (each.fields.title?.type === 'text' ? 'title' : undefined)
    );
  });
});

// Each holds something that is not plain data, on its first line.
const NOT_DATA = [
  "export default defineCollection({ name: 'B', kind: 'records', fields: {}, extra: compute() });",
  "const name = 'B';\nexport default defineCollection({ name, kind: 'records', fields: {} });",
  'export default defineCollection({ ...base });',
  "export default defineCollection({ name: `${x}`, kind: 'records', fields: {} });",
  'export const blog = defineCollection({});',
  "export default makeCollection({ name: 'B', kind: 'records', fields: {} });",
  "export default defineCollection({ name: 'B', kind: 'records', fields: {}, get x() { return 1 } });",
  "export default defineCollection({ name: 'B', kind: 'records', fields: { [k]: 1 } });",
  "export default defineCollection({ name: 'B', kind: 'records', fields: {}, list: [1,,2] });",
  'export default defineCollection({'
] as const;

it('rejects code that is not plain data, at its line', () => {
  holds(
    Arbitrary.all([
      oneOf(NOT_DATA),
      Arbitrary.schema(
        Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 }))
      )
    ]),
    ([code, blank]) => {
      const result = read(`${'\n'.repeat(blank)}${code}`);

      if (Result.isSuccess(result)) throw new Error('expected a rejection');

      expect(result.failure).toMatchObject({ path: PATH, line: blank + 1 });
      expect(result.failure.message).not.toBe('');
    }
  );
});

it('reads any text without throwing, and points inside it when it rejects', () => {
  holds(matching(/^[ -~\n]{0,80}$/), text => {
    const result = read(text);

    if (Result.isFailure(result) && result.failure.line !== undefined) {
      expect(result.failure.line).toBeGreaterThanOrEqual(1);
      expect(result.failure.line).toBeLessThanOrEqual(text.split('\n').length);
    }
  });
});
