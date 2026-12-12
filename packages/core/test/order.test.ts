import type { CollectionModel, Entry } from '@venda/content';
import { holds, matching, maybe, oneOf } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { expect, it } from 'vitest';
import { sortKey } from '../src/content/order';

const model = (kind: CollectionModel['kind']): CollectionModel => ({
  name: 'Blog',
  kind,
  titleField: 'title',
  bodyField: undefined,
  fields: { title: { type: 'text' } }
});

const entry = Arbitrary.all({
  slug: matching(/^[a-z]{1,6}$/),
  draft: Arbitrary.schema(Schema.Boolean),
  title: maybe(matching(/^ ?[A-Za-zÉé ]{0,8}$/u)),
  publishedAt: maybe(
    matching(
      /^20[0-9]{2}-(?:0[1-9]|1[0-2])-[0-2][1-9]T[01][0-9]:[0-5][0-9]:[0-5][0-9]\.000Z$/
    )
  )
});

type Generated = typeof entry extends Arbitrary.Arbitrary<infer A> ? A : never;

const asEntry = (each: Generated): Entry => ({
  collection: 'blog',
  slug: each.slug,
  draft: each.draft,
  publishedAt: each.publishedAt,
  data: each.title === undefined ? {} : { title: each.title },
  extra: {}
});

/** The order entries are listed in: by key, then slug. */
const listed = (
  kind: CollectionModel['kind'],
  entries: ReadonlyArray<Generated>
) =>
  entries
    .map(each => ({
      each,
      key: sortKey(model(kind), asEntry(each), each.publishedAt ?? null)
    }))
    .toSorted((a, b) =>
      a.key === b.key
        ? a.each.slug.localeCompare(b.each.slug)
        : a.key < b.key
          ? -1
          : 1
    )
    .map(({ each }) => each);

/** Each entry with the one listed after it. */
const pairs = <A>(items: ReadonlyArray<A>): Array<readonly [A, A]> =>
  items.slice(1).flatMap((after, index) => {
    const before = items[index];

    return before === undefined ? [] : [[before, after]];
  });

it('lists posts drafts first, then newest published, then undated', () => {
  holds(Arbitrary.array(entry, { maxLength: 8 }), entries => {
    const group = (each: Generated) =>
      each.draft ? 0 : each.publishedAt === undefined ? 2 : 1;

    for (const [before, after] of pairs(listed('posts', entries))) {
      expect(group(before)).toBeLessThanOrEqual(group(after));

      if (group(before) === 1 && group(after) === 1)
        expect((before.publishedAt ?? '') >= (after.publishedAt ?? '')).toBe(
          true
        );
    }
  });
});

it('lists pages, singles and records A to Z by title, untitled last', () => {
  holds(
    Arbitrary.all([
      oneOf(['pages', 'single', 'records']),
      Arbitrary.array(entry, { maxLength: 8 })
    ]),
    ([kind, entries]) => {
      const title = (each: Generated) =>
        each.title?.trim().toLocaleLowerCase('en') ?? '';

      for (const [before, after] of pairs(listed(kind, entries))) {
        if (title(after) !== '')
          expect(title(before) !== '' && title(before) <= title(after)).toBe(
            true
          );
      }
    }
  );
});
