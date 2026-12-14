// Duplicate: a new entry from the copy's values, opened in its editor. Its
// slug is the entry's with "-copy" after it; one already taken is refused.
import type { AdminAction } from '@venda/admin';
import { entryPath } from './entries';

export const duplicate: AdminAction = {
  id: 'venda.duplicate',
  label: 'Duplicate',
  icon: 'i-lucide-copy',
  kinds: ['posts', 'pages', 'records', 'taxonomy', 'sections'],
  run: async ({ admin, collection, slug, data }) => {
    const copy = await admin.request(
      admin.api.contentWrite.create({
        params: { collection: collection.slug },
        payload: { slug: `${slug}-copy`, data: { ...data } }
      })
    );

    await admin.navigate(entryPath(copy.collection, copy.slug));
  }
};
