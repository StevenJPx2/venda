// What each person sees when browsing a collection: editors see every
// entry, others only what is published now; paging lists each entry once.
import { name } from '@gdp-ts/core';
import type { UserId } from '@venda/contract';
import { holdsAsync, matching, oneOf } from '@venda/testing';
import { Arbitrary, Effect, Result } from 'effect';
import { expect, it } from 'vitest';
import { canBrowseContent } from '../src/auth';
import { getIndexedEntry, listIndexedEntries } from '../src/content';
import { writeFiles } from '../src/content/files';
import { admin, author, editor, writeHarness } from './write-support';

const WHEN = {
  past: '2020-01-01T00:00:00.000Z',
  future: '2999-01-01T00:00:00.000Z',
  none: undefined
} as const;

const entries = Arbitrary.map(
  Arbitrary.array(
    Arbitrary.all({
      slug: matching(/^[a-z]{1,4}$/),
      draft: oneOf([true, false]),
      when: oneOf(['past', 'future', 'none'])
    }),
    { maxLength: 70 }
  ),
  list => [...new Map(list.map(each => [each.slug, each])).values()]
);

type Generated =
  typeof entries extends Arbitrary.Arbitrary<ReadonlyArray<infer A>>
    ? A
    : never;

const file = ({ slug, draft, when }: Generated) => ({
  path: `blog/${slug}.md`,
  baseSha: null,
  text: [
    '---',
    `title: T ${slug}`,
    ...(draft ? ['draft: true'] : []),
    ...(WHEN[when] === undefined ? [] : [`publishedAt: ${WHEN[when]}`]),
    '---',
    '',
    'Body.',
    ''
  ].join('\n')
});

const stateOf = ({ draft, when }: Generated) =>
  draft ? 'draft' : when === 'future' ? 'future' : 'published';

type Harness = Awaited<ReturnType<typeof writeHarness>>;

/** Every entry the viewer can list, page by page. */
async function listAll(h: Harness, viewer: UserId) {
  const listed: Array<{ slug: string; state: string }> = [];
  let cursor: string | undefined;

  do {
    const page = await h.run(
      name(viewer, user =>
        Effect.flatMap(canBrowseContent(user), proof =>
          listIndexedEntries(user, 'blog', { cursor }, proof)
        )
      )
    );

    expect(page.items.length).toBeLessThanOrEqual(50);
    listed.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);

  return listed;
}

it('lists exactly what each person may see, each entry once, in pages', async () => {
  await holdsAsync(
    Arbitrary.all([entries, oneOf([admin, editor, author])]),
    async ([generated, viewer]) => {
      const h = await writeHarness();

      await h.outside('blog/hello.md', null);
      await h.outside('blog/second.md', null);

      if (generated.length > 0)
        await h.run(
          writeFiles(generated.map(file), {
            author: { id: null, name: 'Import' },
            message: 'Import',
            mode: 'keep'
          })
        );

      const seesAll = viewer !== author;
      const visible = generated.filter(
        each => seesAll || stateOf(each) === 'published'
      );
      const listed = await listAll(h, viewer);

      expect(
        listed
          .map(({ slug, state }) => ({ slug, state }))
          .toSorted((a, b) => a.slug.localeCompare(b.slug))
      ).toEqual(
        visible
          .map(each => ({ slug: each.slug, state: stateOf(each) }))
          .toSorted((a, b) => a.slug.localeCompare(b.slug))
      );

      for (const each of generated.slice(0, 5)) {
        const one = await h.run(
          Effect.result(
            name(viewer, user =>
              Effect.flatMap(canBrowseContent(user), proof =>
                getIndexedEntry(user, 'blog', each.slug, proof)
              )
            )
          )
        );

        expect(
          Result.isSuccess(one) ? one.success.state : one.failure._tag
        ).toBe(visible.includes(each) ? stateOf(each) : 'EntryNotFound');
      }

      const missing = await h.run(
        Effect.result(
          name(viewer, user =>
            Effect.flatMap(canBrowseContent(user), proof =>
              listIndexedEntries(user, 'notes', {}, proof)
            )
          )
        )
      );

      expect(Result.isFailure(missing) && missing.failure._tag).toBe(
        'CollectionNotFound'
      );
      await h.close();
    },
    { runs: 10 }
  );
});
