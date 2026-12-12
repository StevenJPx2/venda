// The media library's reads and writes, shared by its screen and image fields.
import { useAdmin, useAdminAction, useAdminResource } from '@venda/admin';
import type { MediaItem } from '@venda/contract';
import { shallowRef } from 'vue';

export const isImage = (item: MediaItem) => item.type.startsWith('image/');

/** `1536` → `1.5 KB`. */
export function sizeText(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;

  const kb = bytes / 1024;

  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

export function useMediaLibrary() {
  const admin = useAdmin();
  const action = useAdminAction();
  const search = shallowRef('');
  const items = useAdminResource(() =>
    admin.request(
      admin.api.media.list({ query: { q: search.value.trim() || undefined } })
    )
  );

  const upload = (files: ReadonlyArray<File>) =>
    action.perform(async () => {
      for (const file of files)
        await admin.request(
          admin.api.media.upload({
            query: { name: file.name, type: file.type },
            payload: new Uint8Array(await file.arrayBuffer())
          })
        );

      await items.reload();
    });

  const saveAlt = (item: MediaItem, alt: string) =>
    action.perform(async () => {
      await admin.request(
        admin.api.media.update({ params: { id: item.id }, payload: { alt } })
      );
      await items.reload();
    });

  const remove = (item: MediaItem) =>
    action.perform(async () => {
      await admin.request(admin.api.media.remove({ params: { id: item.id } }));
      await items.reload();
    });

  return { search, items, action, upload, saveAlt, remove };
}
