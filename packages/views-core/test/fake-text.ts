// A stand-in AdminText over the plugin's English words, so tests read the
// same sentences the admin shows: {name} filled in, and the one/other form
// of a plural picked by count.
import type { AdminText, TextValues } from '@venda/admin';
import { entriesEn } from '../src/messages/entries-en';
import { settingsEn } from '../src/messages/settings-en';

const EN = new Map(Object.entries({ ...entriesEn, ...settingsEn }));

const fill = (message: string, values?: TextValues) =>
  Object.entries(values ?? {}).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, value),
    message
  );

export const fakeText: AdminText = {
  t: (key, values) => fill(EN.get(key) ?? key, values),
  tn: (key, count, values) => {
    const forms = (EN.get(key) ?? key).split(' | ');
    const form = forms[count === 1 ? 0 : Math.min(1, forms.length - 1)] ?? key;

    return fill(form, { count: String(count), ...values });
  },
  or: (key, fallback) => EN.get(key) ?? fallback,
  locale: () => 'en'
};
