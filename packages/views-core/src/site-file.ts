// A settings screen that edits site.ts: it loads the file, saves from the SHA
// it was read at, and reports a change made elsewhere instead of overwriting it.
import { useAdmin, useAdminAction, useAdminResource } from '@venda/admin';
import type { SiteDocument } from '@venda/contract';
import { onMounted, shallowRef } from 'vue';
import { tagOf } from './autosave';

export function useSiteFile(fill: (site: SiteDocument) => void) {
  const admin = useAdmin();
  const save = useAdminAction();
  const document = useAdminResource(() =>
    admin.request(admin.api.contentWrite.site())
  );
  const conflict = shallowRef(false);
  const saved = shallowRef(false);

  function adopt(site: SiteDocument) {
    document.data.value = site;
    conflict.value = false;
    fill(site);
  }

  async function load() {
    await document.reload();

    if (document.data.value) adopt(document.data.value);
  }

  onMounted(load);

  /** Saves what `write` sends from the loaded SHA, then shows what was saved. */
  const submit = (
    write: (sha: string | null) => Promise<SiteDocument>,
    after: () => Promise<void> = async () => undefined
  ) =>
    save.perform(async () => {
      saved.value = false;
      adopt(
        await write(document.data.value?.sha ?? null).catch(
          (cause: unknown) => {
            conflict.value = tagOf(cause) === 'Conflict';

            throw cause;
          }
        )
      );
      await after();
      saved.value = true;
    });

  return { admin, save, document, conflict, saved, load, submit };
}
