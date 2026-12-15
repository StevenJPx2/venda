import { ModelChange, ModelDocument } from '@venda/contract';
import { expect, it } from 'vitest';
import {
  draftProblem,
  loadedDraft,
  modelJson,
  moved,
  newField,
  renamesOf,
  reviewLines,
  type ModelDraft
} from '../src/model';
import { fakeText } from './fake-text';

const document = (model: ModelDocument['model'], hasComments = false) =>
  new ModelDocument({
    model,
    sha: 'a1',
    hasComments,
    entries: 2,
    saved: 0,
    trashed: 0
  });

const journal = document(
  {
    name: 'Journal',
    kind: 'posts',
    fields: {
      title: { type: 'text', max: 80, required: true },
      rating: { type: 'number', min: 1, max: 5 },
      mood: { type: 'select', options: ['calm', 'busy'] },
      author: { type: 'relation', to: 'authors', label: 'By' },
      body: { type: 'richtext' }
    }
  },
  true
);

const loaded = (): ModelDraft => {
  const { draft } = loadedDraft(journal);

  if (!draft) throw new Error('The journal model should load');

  return draft;
};

it('reads a model into a draft and writes the same model back', () => {
  expect(modelJson(loaded())).toEqual(journal.model);
});

it('explains a model it cannot read', () => {
  const read = loadedDraft(document({ name: 'Broken', kind: 'posts' }));

  expect(read.draft).toBeUndefined();
  expect(read.unreadable).not.toBe('');
});

it('sends a changed key as a rename and leaves new fields out', () => {
  const draft = loaded();
  const fields = draft.fields.map(field =>
    field.key === 'mood' ? { ...field, key: 'feeling' } : field
  );

  expect(
    renamesOf({
      ...draft,
      fields: [...fields, { ...newField(), key: 'extra' }]
    })
  ).toEqual({ mood: 'feeling' });
});

it('finds keys that are blank, taken twice or refused by the model', () => {
  const draft = loaded();
  const [title, ...rest] = draft.fields;

  if (!title) throw new Error('The journal has a title');

  expect(draftProblem(draft, fakeText.t)).toBeUndefined();
  expect(
    draftProblem({ ...draft, fields: [...rest, newField()] }, fakeText.t)
  ).toBe('Every field needs a key.');
  expect(
    draftProblem(
      { ...draft, fields: [...draft.fields, { ...title, id: 99 }] },
      fakeText.t
    )
  ).toBe('Two fields have the key "title".');
  expect(draftProblem({ ...draft, fields: rest }, fakeText.t)).toContain(
    'title field'
  );
});

it('moves an item, and ignores a move out of range', () => {
  expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  expect(moved(['a', 'b', 'c'], 2, 3)).toEqual(['a', 'b', 'c']);
});

it('describes a save in plain words', () => {
  const draft = loaded();
  const change = new ModelChange({
    sha: null,
    entries: ['journal/a.md'],
    saved: 2,
    trashed: 1,
    refused: []
  });
  const next = {
    ...draft,
    fields: draft.fields.flatMap(field => {
      if (field.key === 'body') return [];

      return field.key === 'mood' ? [{ ...field, key: 'feeling' }] : [field];
    })
  };

  expect(reviewLines(change, journal, draft.fields, next, fakeText)).toEqual([
    'Renames mood to feeling.',
    "Removes body and every entry's body text with it.",
    'Writes 1 entry file again.',
    'Moves 2 entries with saved edits to the new fields.',
    'Moves 1 entry in Trash.',
    'config.ts has comments. Saving writes it again without them; its history keeps the old text.'
  ]);
  expect(
    reviewLines(
      new ModelChange({ ...change, entries: [], saved: 0, trashed: 0 }),
      document(journal.model),
      draft.fields,
      draft,
      fakeText
    )
  ).toEqual(['Changes no entry files.']);
});
