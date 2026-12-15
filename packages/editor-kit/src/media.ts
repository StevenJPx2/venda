// The media library's reads and writes, shared by its screen and image fields.
import {
  useAdmin,
  useAdminAction,
  useAdminResource,
  type AdminText
} from '@venda/admin';
import type { MediaItem, MediaKind } from '@venda/contract';
import { shallowRef } from 'vue';

export const isImage = (item: MediaItem) => item.type.startsWith('image/');

/** The file's address for a preview, new after each replacement, past any cache. */
export const previewOf = (item: MediaItem, width?: number) =>
  width
    ? `${item.url}?v=${item.version}&w=${width}`
    : `${item.url}?v=${item.version}`;

/** `1536` → `1.5 KB`, in the admin's language. */
export function sizeText(bytes: number, text: AdminText) {
  if (bytes < 1024) return text.t('kit.size.bytes', { size: String(bytes) });

  const kb = bytes / 1024;
  const decimal = (value: number) =>
    value.toLocaleString(text.locale(), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });

  return kb < 1024
    ? text.t('kit.size.kb', { size: decimal(kb) })
    : text.t('kit.size.mb', { size: decimal(kb / 1024) });
}

// The folder filter's values besides a folder's own name.
export const ALL_FOLDERS = '*';

export const NO_FOLDER = '-';

/** The list's folder filter for the one chosen: undefined for all, empty for none. */
export const folderQueryOf = (chosen: string) => {
  if (chosen === ALL_FOLDERS) return undefined;

  return chosen === NO_FOLDER ? '' : chosen;
};

const KINDS: ReadonlyArray<MediaKind | 'all'> = [
  'all',
  'image',
  'video',
  'audio',
  'document'
];

/** The kind filter's choices, labelled in the admin's language. */
export const kindItems = (t: AdminText['t']) =>
  KINDS.map(value => ({ label: t(`kit.kinds.${value}`), value }));

/** What a file's details sheet can change. */
interface MediaChanges {
  readonly alt?: string;
  readonly caption?: string;
  readonly folder?: string;
  readonly focus?: { readonly x: number; readonly y: number } | null;
}

type Admin = ReturnType<typeof useAdmin>;

/** Changes to files: each runs as the library's action, then reloads it. */
function mediaWrites(
  admin: Admin,
  action: ReturnType<typeof useAdminAction>,
  reload: () => Promise<void>
) {
  // The request starts inside the action, so its failure shows as the action's error.
  const run = <T>(write: () => Promise<T>) =>
    action.perform(async () => {
      await write();
      await reload();
    });

  return {
    save: (item: MediaItem, changes: MediaChanges) =>
      run(() =>
        admin.request(
          admin.api.media.update({ params: { id: item.id }, payload: changes })
        )
      ),
    replace: (item: MediaItem, file: File) =>
      run(async () =>
        admin.request(
          admin.api.media.replace({
            params: { id: item.id },
            query: { type: file.type },
            payload: new Uint8Array(await file.arrayBuffer())
          })
        )
      ),
    remove: (item: MediaItem) =>
      run(() =>
        admin.request(admin.api.media.remove({ params: { id: item.id } }))
      ),
    bulk: (
      ids: ReadonlyArray<string>,
      what: 'move' | 'delete',
      into?: string
    ) =>
      run(() =>
        admin.request(
          admin.api.media.bulk({
            payload:
              into === undefined
                ? { ids: [...ids], action: what }
                : { ids: [...ids], action: what, folder: into }
          })
        )
      )
  };
}

export function useMediaLibrary() {
  const admin = useAdmin();
  const action = useAdminAction();
  const search = shallowRef('');
  const folder = shallowRef(ALL_FOLDERS);
  const kind = shallowRef<MediaKind | 'all'>('all');
  const items = useAdminResource(() =>
    admin.request(
      admin.api.media.list({
        query: {
          q: search.value.trim() || undefined,
          folder: folderQueryOf(folder.value),
          kind: kind.value === 'all' ? undefined : kind.value
        }
      })
    )
  );
  const folders = useAdminResource(() =>
    admin.request(admin.api.media.folders())
  );

  const reload = async () => {
    await Promise.all([items.reload(), folders.reload()]);
  };

  // Each changes what the grid shows, and reloads it.
  const filters = {
    bySearch: (q: string) => {
      search.value = q;
      void items.reload();
    },
    byFolder: (name: string) => {
      folder.value = name;
      void items.reload();
    },
    byKind: (value: string) => {
      kind.value = KINDS.find(each => each === value) ?? 'all';
      void items.reload();
    }
  };

  // A new file goes into the folder being looked at.
  const upload = (files: ReadonlyArray<File>) =>
    action.perform(async () => {
      const into = folderQueryOf(folder.value) || undefined;

      for (const file of files)
        await admin.request(
          admin.api.media.upload({
            query: { name: file.name, type: file.type, folder: into },
            payload: new Uint8Array(await file.arrayBuffer())
          })
        );

      await reload();
    });

  return {
    search,
    folder,
    kind,
    items,
    folders,
    action,
    reload,
    ...filters,
    upload,
    ...mediaWrites(admin, action, reload)
  };
}

export type MediaLibraryState = ReturnType<typeof useMediaLibrary>;
