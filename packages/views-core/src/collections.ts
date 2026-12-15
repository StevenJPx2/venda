// How collections are grouped wherever they are listed (docs/redesign.md):
// Writing (posts, then pages), then Site (one-of-a-kind content such as the
// home page), then Data (records); A to Z by name within each group.
import type { AdminRuntime, AdminText, NavItem } from '@venda/admin';
import type { CollectionSummary } from '@venda/contract';

type Kind = CollectionSummary['kind'];

const RANK: Record<Kind, number> = {
  posts: 0,
  pages: 1,
  single: 2,
  records: 3,
  taxonomy: 4,
  // Beside single entries, under Site.
  sections: 2
};

// The heading each group shows in the sidebar.
const GROUP: Record<Kind, string> = {
  posts: 'Writing',
  pages: 'Writing',
  single: 'Site',
  records: 'Data',
  taxonomy: 'Data',
  sections: 'Site'
};

export const KIND_ICON: Record<Kind, string> = {
  posts: 'i-lucide-pen-line',
  pages: 'i-lucide-file-text',
  single: 'i-lucide-file',
  records: 'i-lucide-table-2',
  taxonomy: 'i-lucide-tags',
  sections: 'i-lucide-layout-template'
};

/**
 * A collection screen's heading: its own name and description from its
 * config.ts. Before the models load, and with no description, nothing is made up.
 */
export const collectionHeading = (
  collection: CollectionSummary | undefined,
  t: AdminText['t']
) => ({
  title: collection?.name ?? t('content.title'),
  back: { to: '/content', label: t('content.title') },
  description: collection?.description ?? undefined
});

/** Where a listed collection opens, and the line under its name. */
export function collectionRow(
  collection: CollectionSummary,
  settings: boolean,
  tn: AdminText['tn']
): { to: string; note: string } {
  const slug = encodeURIComponent(collection.slug);
  const fields = collection.fields.length;

  return settings
    ? {
        to: `/settings/collections/${slug}`,
        note: `content/${collection.slug}/ · ${tn('content.collections.fields', fields)}`
      }
    : {
        to: `/content/${slug}`,
        note: collection.description ?? `content/${collection.slug}/`
      };
}

export const byKind = (collections: ReadonlyArray<CollectionSummary>) =>
  [...collections].sort(
    (a, b) =>
      RANK[a.kind] - RANK[b.kind] ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  );

/** The sidebar's links under Content: one per collection, grouped by kind. */
export async function collectionLinks(
  admin: AdminRuntime
): Promise<ReadonlyArray<NavItem>> {
  const collections = await admin.request(admin.api.adminContent.collections());

  return byKind(collections).map(collection => ({
    label: collection.name,
    icon: KIND_ICON[collection.kind],
    to: `/content/${encodeURIComponent(collection.slug)}`,
    group: GROUP[collection.kind]
  }));
}
