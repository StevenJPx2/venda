import { awkwardText, holds, matching, oneOf } from '@venda/testing';
import { Arbitrary, Effect, Result } from 'effect';
import { expect, it } from 'vitest';
import {
  InvalidConfig,
  printSiteConfig,
  readSiteConfig,
  type SiteSettings
} from '../src';

const read = (source: string) =>
  Effect.runSync(Effect.result(readSiteConfig('site.ts', source)));

/** Where a printed `site.ts` opens its settings object. */
const SETTINGS_LINE = 3;

function rejected(source: string) {
  const result = read(source);

  if (Result.isSuccess(result)) throw new Error('expected a rejection');

  return result.failure;
}

it('takes an empty definition: every setting is optional', () => {
  expect(Result.getOrThrow(read('export default defineSite({});'))).toEqual({});
});

const tooLong = (min: number) =>
  matching(new RegExp(`^[a-z]{${min},${min + 20}}$`));

const invalid = Arbitrary.flatMap(
  oneOf(['name', 'empty name', 'url', 'screen']),
  (kind): Arbitrary.Arbitrary<SiteSettings> => {
    switch (kind) {
      case 'name':
        return Arbitrary.map(tooLong(61), name => ({ name }));
      case 'empty name':
        return Arbitrary.Constant({ name: '' });
      case 'url':
        return Arbitrary.map(
          matching(/^(?:ftp:\/\/|www\.|\/)?[a-z.]{1,12}$/),
          url => ({
            url
          })
        );
      case 'screen':
        return Arbitrary.map(
          Arbitrary.all([awkwardText(8), tooLong(301)]),
          ([page, text]) => ({ screens: { [page]: text } })
        );
    }
  }
);

it('rejects settings outside their rules, at the settings object', () => {
  holds(invalid, settings => {
    const error = rejected(printSiteConfig(settings));

    expect(error).toBeInstanceOf(InvalidConfig);
    expect(error.path).toBe('site.ts');
    expect(error.line).toBe(SETTINGS_LINE);
    expect(error.message).not.toBe('');
  });
});

it('rejects any call but defineSite', () => {
  holds(matching(/^[a-zA-Z]{1,12}$/), callee => {
    const source = `export default ${callee}({ name: 'X' });`;

    if (callee === 'defineSite')
      expect(Result.isSuccess(read(source))).toBe(true);
    else expect(rejected(source)).toMatchObject({ path: 'site.ts', line: 1 });
  });
});
