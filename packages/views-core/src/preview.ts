// The site's page for an entry's saved edits: the collection's previewUrl
// with the entry's slug and a preview token in it.
export const previewAddress = (template: string, slug: string, token: string) =>
  template
    .split('{slug}')
    .join(encodeURIComponent(slug))
    .split('{token}')
    .join(encodeURIComponent(token));
