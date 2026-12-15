// readingText in the admin's language: the writer's English words with
// {name} filled in and the one/other plural form picked by count.
import type { AdminText } from '@venda/admin';
import { expect, it } from 'vitest';
import { en as writerEn } from '../src/messages/writer-en';
import { readingText } from '../src/reading';

const en: Readonly<Record<string, string>> = writerEn;

const text: AdminText = {
  t: (key, values) =>
    Object.entries(values ?? {}).reduce(
      (words, [name, value]) => words.replaceAll(`{${name}}`, value),
      en[key] ?? key
    ),
  tn: (key, count, values) => {
    const forms = (en[key] ?? key).split(' | ');
    const form = forms[count === 1 ? 0 : Math.min(1, forms.length - 1)] ?? key;

    return Object.entries({ count: String(count), ...values }).reduce(
      (words, [name, value]) => words.replaceAll(`{${name}}`, value),
      form
    );
  },
  or: (_key, fallback) => fallback,
  locale: () => 'en'
};

it('counts words and rounds the minutes, at least one', () => {
  expect(readingText(0, text)).toBe('No words yet');
  expect(readingText(1, text)).toBe('1 word · 1 min read');
  expect(readingText(1204, text)).toBe('1,204 words · 5 min read');
});
