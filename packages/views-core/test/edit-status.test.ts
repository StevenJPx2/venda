import { WorkingCopy } from '@venda/contract';
import { holds } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { expect, it } from 'vitest';
import {
  editStateOf,
  editStatus,
  isReadonly,
  type EditState
} from '../src/edit-status';
import { stateLabel } from '../src/text';
import { fakeText } from './fake-text';

const bool = Arbitrary.schema(Schema.Boolean);

const flags = Arbitrary.all({ forbidden: bool, elsewhere: bool, busy: bool });

it('lets an editor change a loaded, idle copy only', () => {
  holds(Arbitrary.all([bool, flags]), ([loaded, each]) => {
    expect(isReadonly(loaded, each)).toBe(
      !loaded || each.forbidden || each.elsewhere || each.busy
    );
  });
});

const STATES = ['published', 'draft', 'future', undefined] as const;

/** Every edit state there is. */
const everyState: EditState[] = STATES.flatMap(state =>
  Array.from({ length: 2 ** 7 }, (_, bits): EditState => {
    const bit = (at: number) => (bits & (1 << at)) !== 0;

    return {
      loaded: bit(0),
      forbidden: bit(1),
      elsewhere: bit(2),
      saving: bit(3),
      changedOutside: bit(4),
      dirty: bit(5),
      canPublish: bit(6),
      state
    };
  })
);

/** What the person needs to know first, as the editor's rules rank it. */
const situation = (edit: EditState) => {
  const file = edit.state ?? 'published';

  if (edit.forbidden) return `read-only ${file}`;
  if (!edit.loaded) return 'nothing yet';
  if (edit.elsewhere) return 'edited elsewhere';
  if (edit.saving) return 'saving';
  if (edit.changedOutside) return 'changed outside';
  if (edit.dirty) return edit.canPublish ? 'not published' : 'waiting';

  return `file ${file}`;
};

it('says the one thing that matters most, the same words for the same situation', () => {
  const said = new Map<string, Set<string>>();

  for (const edit of everyState) {
    const words = said.get(situation(edit)) ?? new Set();

    words.add(editStatus(edit, fakeText.t));
    said.set(situation(edit), words);
  }

  const statuses = [...said.values()].map(words => [...words]);

  // One status per situation, and a different one for each.
  expect(statuses.every(words => words.length === 1)).toBe(true);
  expect(new Set(statuses.flat()).size).toBe(said.size);
  expect([...(said.get('nothing yet') ?? [])]).toEqual(['']);

  for (const state of ['published', 'draft', 'future'] as const) {
    expect([...(said.get(`file ${state}`) ?? [])]).toEqual([
      stateLabel(state, fakeText.t)
    ]);
    expect([...(said.get(`read-only ${state}`) ?? [])][0]).toContain(
      stateLabel(state, fakeText.t)
    );
  }
});

it('reads the state from a loaded copy, and from none', () => {
  const copy = Arbitrary.map(
    Arbitrary.all({ dirty: bool, changedOutside: bool, canPublish: bool }),
    each =>
      new WorkingCopy({
        collection: 'blog',
        slug: 'hello',
        revision: 3,
        baseSha: 'abc',
        data: {},
        publishedAt: null,
        unpublishAt: null,
        currentSha: 'def',
        ownerId: null,
        updatedBy: null,
        updatedAt: null,
        indexProblem: null,
        ...each
      })
  );

  holds(Arbitrary.all([copy, flags]), ([each, given]) => {
    const expected = {
      forbidden: given.forbidden,
      elsewhere: given.elsewhere,
      saving: given.busy,
      state: 'draft'
    };

    expect(editStateOf(each, given, 'draft')).toEqual({
      ...expected,
      loaded: true,
      dirty: each.dirty,
      changedOutside: each.changedOutside,
      canPublish: each.canPublish
    });
    expect(editStateOf(undefined, given, 'draft')).toEqual({
      ...expected,
      loaded: false,
      dirty: false,
      changedOutside: false,
      canPublish: false
    });
  });
});
