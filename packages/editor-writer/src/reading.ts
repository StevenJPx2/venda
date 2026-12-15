import type { AdminText } from '@venda/admin';

// Words read per minute, a common middle figure for adults reading prose.
const WORDS_PER_MINUTE = 230;

/** "1,204 words · 6 min read", or "No words yet", in the admin's language. */
export function readingText(words: number, text: AdminText): string {
  if (words === 0) return text.t('writer.reading.empty');

  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  const counted = text.tn('writer.reading.words', words, {
    number: words.toLocaleString(text.locale())
  });

  return text.t('writer.reading.summary', {
    words: counted,
    minutes: String(minutes)
  });
}
