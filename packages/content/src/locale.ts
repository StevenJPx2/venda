// Languages. A site lists its locales in site.ts, the first being the default.
// A translation is an entry of its own, `<slug>.<locale>.md`, beside the entry
// it translates, so it has its own draft, history and publishing.

/** A locale code: lowercase, like `fr`, `pt-br` or `zh-hant`. */
export const LOCALE = '[a-z]{2,3}(?:-[a-z0-9]{2,8})*';

const LOCALE_ONLY = new RegExp(`^${LOCALE}$`);

const TRANSLATION = new RegExp(`^(.+)\\.(${LOCALE})$`);

export const isLocale = (text: string) => LOCALE_ONLY.test(text);

/** The entry a translation translates, and its locale; none for an entry in the default locale. */
export function translationOf(slug: string) {
  const [, base, locale] = TRANSLATION.exec(slug) ?? [];

  return base && locale ? { base, locale } : undefined;
}

/** A translation's slug: `hello` in `fr` is `hello.fr`. */
export const translationSlug = (base: string, locale: string) =>
  `${base}.${locale}`;
