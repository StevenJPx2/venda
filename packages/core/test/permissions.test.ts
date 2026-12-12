// Who may do what with an entry, for every role and every owner: editors
// and administrators edit, publish and assign any entry; an author edits
// and publishes their own; a contributor edits their own and publishes
// nothing; a disabled person does nothing.
import { name } from '@gdp-ts/core';
import type { UserId } from '@venda/contract';
import { holdsAsync, oneOf } from '@venda/testing';
import { eq } from 'drizzle-orm';
import { Arbitrary, Effect, Result, Schema } from 'effect';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { canAssignOwner, canEditEntry, canPublishEntry } from '../src/auth';
import { users } from '../src/auth/schema';
import { Database } from '../src/database';
import {
  admin,
  author,
  contributor,
  createCopy,
  editor,
  entryRef,
  other,
  writeHarness
} from './write-support';

let h: Awaited<ReturnType<typeof writeHarness>>;

beforeAll(async () => {
  h = await writeHarness();
});

afterAll(() => h.close());

const PEOPLE = { admin, editor, author, other, contributor };

const ROLE = {
  admin: 'administrator',
  editor: 'editor',
  author: 'author',
  other: 'author',
  contributor: 'contributor'
} as const;

let entries = 0;

/** The tag a check fails with, or 'ok'. */
const outcome = async <A, E extends { readonly _tag: string }>(
  effect: Effect.Effect<A, E, Database>
) => {
  const result = await h.run(Effect.result(effect));

  return Result.isFailure(result) ? result.failure._tag : 'ok';
};

const setStatus = (id: UserId, status: 'active' | 'disabled') =>
  h.run(
    Effect.flatMap(Database, db =>
      db.update(users).set({ status }).where(eq(users.id, id))
    )
  );

it('lets each person edit, publish and assign exactly what their role allows', async () => {
  await holdsAsync(
    Arbitrary.all([
      oneOf(['admin', 'editor', 'author', 'other', 'contributor']),
      oneOf(['admin', 'editor', 'author', 'other', 'contributor']),
      Arbitrary.schema(Schema.Boolean)
    ]),
    async ([creator, actor, disabled]) => {
      entries += 1;

      const ref = entryRef(`entry-${entries}`);

      await h.run(createCopy(ref.slug, { title: 'T' }, PEOPLE[creator]));

      if (disabled) await setStatus(PEOPLE[actor], 'disabled');

      const id = PEOPLE[actor];
      const role = ROLE[actor];
      const editorLike = role === 'administrator' || role === 'editor';
      const owns = creator === actor;
      const allowed = (yes: boolean) =>
        disabled ? 'Unauthenticated' : yes ? 'ok' : 'Forbidden';

      expect(
        await outcome(
          name(id, ref, (user, entry) =>
            Effect.asVoid(canEditEntry(user, entry))
          )
        )
      ).toBe(allowed(editorLike || owns));
      expect(
        await outcome(
          name(id, ref, (user, entry) =>
            Effect.asVoid(canPublishEntry(user, entry))
          )
        )
      ).toBe(allowed(role !== 'contributor' && (editorLike || owns)));
      expect(
        await outcome(
          name(id, ref, (user, entry) =>
            Effect.asVoid(canAssignOwner(user, entry))
          )
        )
      ).toBe(allowed(editorLike));

      await setStatus(id, 'active');
    },
    { runs: 40 }
  );
});
