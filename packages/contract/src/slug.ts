// Slugs: the one place that decides how words become the lowercase,
// hyphen-joined form an entry's address uses, finished or still being typed.
const wordsOf = (text: string) =>
  text
    .normalize('NFKD')
    .replaceAll(/\p{Mark}/gu, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-');

/** The slug a title suggests: lowercase words joined by hyphens, accents dropped. */
export const slugOf = (title: string) =>
  wordsOf(title)
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');

/** Text as a slug while it is typed: a trailing hyphen stays, so the next word stays separate. */
export const slugWhileTyping = (text: string) =>
  wordsOf(text).replace(/^-+/, '');
