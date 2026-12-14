// The site's own settings as `content/site.ts` declares them: what the site is
// called, where it lives, and the admin's copy in the owner's words.
import { Result, Schema } from 'effect';
import type { Json } from './literal';
import { isLocale } from './locale';

const atMost = (max: number) =>
  Schema.isMaxLength(max, { expected: `at most ${max} characters` });

const SiteInput = Schema.Struct({
  // Shown in the admin's sidebar and its window titles.
  name: Schema.optional(Schema.NonEmptyString.check(atMost(60))),
  url: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isPattern(/^https?:\/\/[^\s/]+/, {
          expected: 'an http or https address'
        })
      )
    )
  ),
  // A screen's description by its page id, replacing the one its plugin
  // gives; an empty string shows none.
  screens: Schema.optional(
    Schema.Record(Schema.String, Schema.String.check(atMost(300)))
  ),
  // The languages entries are written in; the first is the default. A
  // translation of `hello` into `fr` is the entry `hello.fr`.
  locales: Schema.optional(
    Schema.NonEmptyArray(
      Schema.String.check(
        Schema.makeFilter(isLocale, {
          expected: 'a lowercase locale code, like en, fr or pt-br'
        })
      )
    ).check(
      Schema.makeFilter(locales => new Set(locales).size === locales.length, {
        expected: 'each locale once'
      })
    )
  )
});

export type SiteSettings = typeof SiteInput.Type;

const decodeSite = Schema.decodeUnknownResult(SiteInput);

/** Site settings from their JSON form, checked the same way as `site.ts`. */
export const siteFrom = (value: Json): Result.Result<SiteSettings, string> =>
  Result.mapError(decodeSite(value), error => error.message);
