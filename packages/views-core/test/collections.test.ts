import { CollectionSummary } from '@venda/contract';
import { expect, it } from 'vitest';
import { byKind, collectionHeading, collectionRow } from '../src/collections';
import { fakeText } from './fake-text';

const collection = (
  name: string,
  kind: CollectionSummary['kind']
): CollectionSummary =>
  new CollectionSummary({
    slug: name.toLowerCase(),
    name,
    description: null,
    kind,
    view: null,
    editor: null,
    titleField: null,
    bodyField: null,
    previewUrl: null,
    path: null,
    fields: []
  });

it('heads a collection with its own name and description, inventing none', () => {
  const journal = new CollectionSummary({
    ...collection('Journal', 'posts'),
    description: 'Notes, newest first.'
  });

  expect(collectionHeading(journal, fakeText.t)).toMatchObject({
    title: 'Journal',
    description: 'Notes, newest first.'
  });
  expect(
    collectionHeading(collection('Authors', 'records'), fakeText.t).description
  ).toBe(undefined);
  expect(collectionHeading(undefined, fakeText.t).title).not.toBe('');
  expect(collectionHeading(undefined, fakeText.t).description).toBe(undefined);
});

it('lists writing first, then singles, then records, A to Z within each', () => {
  const sorted = byKind([
    collection('Authors', 'records'),
    collection('home', 'single'),
    collection('Pages', 'pages'),
    collection('journal', 'posts'),
    collection('Blog', 'posts'),
    collection('Settings', 'single')
  ]);

  expect(sorted.map(each => each.name)).toEqual([
    'Blog',
    'journal',
    'Pages',
    'home',
    'Settings',
    'Authors'
  ]);
});

it('opens a collection under Content and its model under Settings', () => {
  const journal = new CollectionSummary({
    ...collection('Journal', 'posts'),
    description: 'Notes.'
  });

  expect(collectionRow(journal, false, fakeText.tn)).toEqual({
    to: '/content/journal',
    note: 'Notes.'
  });
  expect(
    collectionRow(collection('Authors', 'records'), false, fakeText.tn).note
  ).toBe('content/authors/');
  expect(collectionRow(journal, true, fakeText.tn)).toEqual({
    to: '/settings/collections/journal',
    note: 'content/journal/ · 0 fields'
  });
});
