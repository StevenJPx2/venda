// Words read per minute, a common middle figure for adults reading prose.
const WORDS_PER_MINUTE = 230;

/** "1,204 words · 6 min read", or "No words yet". */
export function readingText(words: number): string {
  if (words === 0) return 'No words yet';

  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));

  return `${words.toLocaleString('en')} ${words === 1 ? 'word' : 'words'} · ${minutes} min read`;
}
