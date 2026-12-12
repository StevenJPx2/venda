import { holds, awkwardText, matching, maybe, record } from '@venda/testing';
import { Arbitrary, Effect, Result, Schema } from 'effect';
import { expect, it } from 'vitest';
import {
  printSiteConfig,
  readSiteConfig,
  siteFrom,
  type SiteSettings
} from '../src';

const read = (source: string) =>
  Result.getOrThrow(
    Effect.runSync(Effect.result(readSiteConfig('site.ts', source)))
  );

const settings: Arbitrary.Arbitrary<SiteSettings> = Arbitrary.map(
  Arbitrary.all({
    name: maybe(matching(/^[^\s].{0,40}$/u)),
    url: maybe(matching(/^https?:\/\/[a-z0-9.-]{1,20}(?:\/[ -~]{0,20})?$/)),
    screens: maybe(record(awkwardText(12), awkwardText(40)))
  }),
  each =>
    Result.getOrThrow(
      siteFrom(
        Object.fromEntries(
          Object.entries(each).flatMap(
            ([key, value]): Array<[string, Schema.Json]> =>
              value === undefined ? [] : [[key, value]]
          )
        )
      )
    )
);

/** What reading gives back: an empty `screens` is left out of the file. */
const kept = ({ screens, ...rest }: SiteSettings): SiteSettings =>
  screens === undefined || Object.keys(screens).length === 0
    ? rest
    : { ...rest, screens };

it('prints settings that read back as the same settings', () => {
  holds(settings, each => {
    expect(read(printSiteConfig(each))).toEqual(kept(each));
  });
});

it('prints one form: printing what it reads gives the same file', () => {
  holds(settings, each => {
    const printed = printSiteConfig(each);

    expect(printSiteConfig(read(printed))).toBe(printed);
  });
});
