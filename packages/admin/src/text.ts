// The admin's words in the reader's language. The host (apps/admin) provides
// them from @nuxtjs/i18n; each plugin brings its own messages (AdminPlugin's
// `messages`), English first, keyed under its own name.
import { inject, type InjectionKey } from 'vue';

/** Named values put into a message: `{name}` in "Delete {name}?". */
export type TextValues = Readonly<Record<string, string>>;

/** A locale's messages by key: `{ 'content.save': 'Save' }`. */
export type LocaleMessages = Readonly<Record<string, string>>;

/** Messages by locale: `{ en: { … }, fr: { … } }`. Locales left out read English. */
export type PluginMessages = Readonly<Record<string, LocaleMessages>>;

export interface AdminText {
  /** The message for `key`, English when the language has none. */
  readonly t: (key: string, values?: TextValues) => string;
  /** The form of "One entry | {count} entries" for `count`, which `{count}` holds. */
  readonly tn: (key: string, count: number, values?: TextValues) => string;
  /** The message for `key` when there is one, else `fallback`: for words plugins declare in English. */
  readonly or: (key: string, fallback: string) => string;
  /** The admin's language, like `en` or `fr`. */
  readonly locale: () => string;
}

export const AdminTextKey: InjectionKey<AdminText> = Symbol('venda-admin-text');

// Without a host, as in a plugin's own tests: keys and English fallbacks.
const keysOnly: AdminText = {
  t: key => key,
  tn: key => key,
  or: (_key, fallback) => fallback,
  locale: () => 'en'
};

export const useText = (): AdminText => inject(AdminTextKey, keysOnly);
