import { CollectionField, CollectionSummary } from '@venda/contract';
import { fieldLabel } from '@venda/admin';
import { expect, it } from 'vitest';
import { tableColumns } from '../src/table';
import { fakeText } from './fake-text';

const field = (key: string, type: string, label: string | null = null) =>
  new CollectionField({
    key,
    type,
    label,
    help: null,
    required: false,
    options: null,
    min: null,
    max: null,
    to: null,
    many: false,
    items: null,
    blocks: null,
    fields: null
  });

const records = (titleField: string | null) =>
  new CollectionSummary({
    slug: 'authors',
    name: 'Authors',
    description: null,
    kind: 'records',
    view: null,
    editor: null,
    titleField,
    bodyField: 'bio',
    previewUrl: null,
    path: null,
    fields: [
      field('role', 'text'),
      field('name', 'text'),
      field('bio', 'richtext'),
      field('email', 'url', 'Email address'),
      field('active', 'boolean'),
      field('joined', 'date')
    ]
  });

it('names the entry by its title field, then three more fields in config order, without the body', () => {
  const model = records('name');
  const labelOf = (key: string) =>
    fieldLabel(
      model.fields.find(each => each.key === key) ?? field(key, 'text')
    );

  expect(tableColumns(model, fakeText.t)).toEqual({
    entry: labelOf('name'),
    columns: ['role', 'email', 'active'].map(key => ({
      key,
      label: labelOf(key)
    }))
  });
});

it('names the entry column plainly when the model has no title field', () => {
  const { entry, columns } = tableColumns(records(null), fakeText.t);

  expect(entry).not.toBe('');
  expect(columns.map(column => column.key)).toEqual(['role', 'name', 'email']);
});
