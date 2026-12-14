// The site's own settings as `content/site.ts` declares them: what the site is
// called, where it lives, and the admin's copy in the owner's words.
import { Result, Schema } from 'effect';
import type { Json } from './literal';
import { isLocale } from './locale';

const atMost = (max: number) =>
  Schema.isMaxLength(max, { expected: `at most ${max} characters` });

const HTTP = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(/^https?:\/\/[^\s/]+/, {
      expected: 'an http or https address'
    })
  )
);

/** Redirects a site keeps at most. */
const REDIRECTS = 500;

// A site path, or a prefix ending in /* that takes every path under it.
const FROM = /^\/[^\s?#*]*(?:\/\*)?$/;

// A site path (a prefix's ends in /* to carry the rest over) or an address.
const TO = /^(?:\/[^\s]*|https?:\/\/\S+)$/;

const Redirect = Schema.Struct({
  from: Schema.String.check(
    Schema.isPattern(FROM, {
      expected: 'a path starting with /, like /old or /blog/*'
    })
  ),
  to: Schema.String.check(
    atMost(500),
    Schema.isPattern(TO, { expected: 'a path starting with /, or an address' })
  ),
  // 301 unless it says: moved for good.
  status: Schema.optional(Schema.Literals([301, 302, 307, 308]))
});

const SiteInput = Schema.Struct({
  // Shown in the admin's sidebar and its window titles.
  name: Schema.optional(Schema.NonEmptyString.check(atMost(60))),
  url: Schema.optional(HTTP),
  // What the site is about, for its pages and search results.
  description: Schema.optional(Schema.NonEmptyString.check(atMost(300))),
  // The site's logo, a media library address.
  logo: Schema.optional(Schema.NonEmptyString.check(atMost(500))),
  // Links to the site elsewhere, like its GitHub or Mastodon.
  social: Schema.optional(
    Schema.Array(
      Schema.Struct({
        label: Schema.NonEmptyString.check(atMost(60)),
        url: HTTP
      })
    ).check(Schema.isMaxLength(20, { expected: 'at most 20 links' }))
  ),
  // What a site may theme itself with: an accent colour and light or dark.
  theme: Schema.optional(
    Schema.Struct({
      accent: Schema.optional(
        Schema.String.check(
          Schema.isPattern(/^#[0-9a-fA-F]{6}$/, {
            expected: 'a hex color, like #6366f1'
          })
        )
      ),
      mode: Schema.optional(Schema.Literals(['light', 'dark', 'system']))
    })
  ),
  // Paths search engines are asked not to visit (robots.txt).
  robots: Schema.optional(
    Schema.Array(
      Schema.String.check(
        Schema.isPattern(/^\/\S*$/, { expected: 'a path starting with /' })
      )
    ).check(Schema.isMaxLength(100, { expected: 'at most 100 paths' }))
  ),
  // Old paths and where they went, checked in order; each from once.
  redirects: Schema.optional(
    Schema.Array(Redirect).check(
      Schema.isMaxLength(REDIRECTS, {
        expected: `at most ${REDIRECTS} redirects`
      }),
      Schema.makeFilter(
        redirects =>
          new Set(redirects.map(each => each.from)).size === redirects.length,
        { expected: 'each from path once' }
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
