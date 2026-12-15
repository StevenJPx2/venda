import { holdsAsync, matching, oneOf } from '@venda/testing';
import { InvalidContent } from '@venda/contract';
import { Arbitrary, Effect } from 'effect';
import { expect, it } from 'vitest';
import { AdminRequestError, request } from '../src/runtime';

const TAGS = [
  'InvalidCredentials',
  'Unauthenticated',
  'Forbidden',
  'LastAdministrator',
  'EmailTaken',
  'InvitationNotFound',
  'TokenNotFound',
  'CollectionNotFound',
  'EntryNotFound',
  'EntryTrashed',
  'EntryNotTrashed',
  'UserNotFound',
  'TooManyAttempts',
  'EditedElsewhere',
  'Conflict',
  'ContentTooLarge',
  'SlugTaken',
  'MediaNotFound',
  'FileNotFound',
  'UploadLinkNotFound',
  'RedirectNotFound',
  'CommentNotFound',
  'CommentsClosed',
  'TooManyComments',
  'UnknownLocale',
  'PreviewNotFound',
  'CannotExpand',
  'CannotFilter'
] as const;

/** What a failed call throws. */
const thrown = async <E>(failure: E) => {
  const error = await request(Effect.fail(failure)).then(
    () => undefined,
    (cause: unknown) => cause
  );

  expect(error).toBeInstanceOf(AdminRequestError);

  return error instanceof AdminRequestError
    ? error
    : new AdminRequestError('', '');
};

it('passes a successful call through', async () => {
  await holdsAsync(matching(/^.{0,12}$/), async value => {
    expect(await request(Effect.succeed(value))).toBe(value);
  });
});

it("keeps each domain error's tag, with words of its own for each", async () => {
  const messages = new Set<string>();

  for (const tag of TAGS) {
    const error = await thrown({ _tag: tag });

    expect(error.tag).toBe(tag);
    expect(error.message).not.toBe('');
    messages.add(error.message);
  }

  expect(messages.size).toBe(TAGS.length);
});

it("shows the server's reason, and an invalid file's own message, as given", async () => {
  await holdsAsync(
    Arbitrary.all([oneOf(TAGS), matching(/^[A-Za-z ]{1,20}$/)]),
    async ([tag, words]) => {
      expect((await thrown({ _tag: tag, reason: words })).message).toBe(words);
      expect(
        (await thrown(new InvalidContent({ message: words }))).message
      ).toBe(words);
      // Only content errors speak for themselves.
      expect((await thrown({ _tag: tag, message: words })).message).toBe(
        (await thrown({ _tag: tag })).message
      );
    }
  );
});

it('never shows infrastructure details', async () => {
  await holdsAsync(matching(/^SQL [a-z]{3,10}$/), async detail => {
    for (const failure of [detail, new Error(detail), { message: detail }]) {
      const error = await thrown(failure);

      expect(error.tag).toBe('Unavailable');
      expect(error.message).not.toContain(detail);
      expect(error.message).not.toBe('');
    }
  });
});
