import { defineTask } from 'nitro/task';
import { venda } from '../../app';
import { siteObject } from '../../site';

// Daily (nitro.config.ts's scheduledTasks): entries 30 days in the trash go for good.
export default defineTask({
  meta: {
    name: 'content:purge-trash',
    description: 'Empty entries that have been in the trash for 30 days'
  },
  async run() {
    const site = siteObject();
    const purged = site
      ? await site.purgeTrash()
      : await (await venda.load()).purgeTrash();

    return { result: { purged } };
  }
});
