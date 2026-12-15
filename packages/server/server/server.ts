import { adminResponse } from './admin';
import { venda } from './app';
import { siteObject } from './site';

export { VendaSite } from './site';

export default {
  async fetch(request: Request): Promise<Response> {
    const site = siteObject();

    return (
      adminResponse(request) ??
      (await (site ?? (await venda.load())).fetch(request))
    );
  }
};
