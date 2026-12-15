// The Nuxt module: what a site installs to read Venda content, with
// preview and editing links for its pages.
import {
  addComponent,
  addImports,
  addServerHandler,
  createResolver,
  defineNuxtModule,
  useLogger
} from '@nuxt/kit';

export interface ModuleOptions {
  /** Base URL of the Venda API, e.g. `https://api.example.com/api`. Overridable at runtime with `NUXT_PUBLIC_VENDA_API_BASE`. */
  apiBase: string;
  /** Send page requests on as site.ts's redirects say (Settings → Redirects). */
  redirects?: boolean;
  /** Serve /sitemap.xml and /robots.txt from the Venda API. */
  sitemap?: boolean;
  /** The admin, for `<VendaEdit>`'s links. Defaults to `/admin` beside the API. Overridable at runtime with `NUXT_PUBLIC_VENDA_ADMIN_URL`. */
  adminUrl?: string;
}

export interface ModulePublicRuntimeConfig {
  venda: { apiBase: string; adminUrl: string };
}

export type {
  VendaBlock,
  VendaCollectionOptions,
  VendaEntriesBlock,
  VendaEntry,
  VendaEntryOptions,
  VendaListOptions,
  VendaMenuItem,
  VendaReference,
  VendaComment,
  VendaNewComment,
  VendaSeo,
  VendaSite
} from './runtime/types';
export type { RichTextDoc } from '@venda/richtext';

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: '@venda/nuxt',
    configKey: 'venda',
    compatibility: { nuxt: '>=4.0.0' }
  },
  defaults: {
    apiBase: '',
    redirects: false,
    sitemap: false
  },
  setup(options, nuxt) {
    const { resolve } = createResolver(import.meta.url);
    const logger = useLogger('@venda/nuxt');

    const configured = (
      nuxt.options.runtimeConfig.public.venda as
        { apiBase?: string } | undefined
    )?.apiBase;
    const apiBase = (configured || options.apiBase).replace(/\/+$/, '');

    nuxt.options.runtimeConfig.public.venda = {
      apiBase,
      adminUrl: options.adminUrl ?? ''
    };

    // `nuxt prepare` (e.g. postinstall) only generates types, so stay quiet there.
    if (!apiBase && !nuxt.options._prepare)
      logger.warn(
        '`venda.apiBase` is not set; content requests will fail until NUXT_PUBLIC_VENDA_API_BASE is provided.'
      );

    const composables = resolve('./runtime/composables/venda');
    addImports(
      [
        'useVenda',
        'useVendaCollection',
        'useVendaEntry',
        'useVendaPreview',
        'useVendaSite',
        'useVendaSeo',
        'useVendaComments'
      ].map(name => ({
        name,
        from: composables
      }))
    );

    addComponent({
      name: 'VendaContent',
      filePath: resolve('./runtime/components/VendaContent')
    });
    addImports({ name: 'mediaSrcset', from: '@venda/richtext' });

    if (options.redirects)
      addServerHandler({
        middleware: true,
        handler: resolve('./runtime/server/redirects')
      });

    for (const route of options.sitemap ? ['/sitemap.xml', '/robots.txt'] : [])
      addServerHandler({
        route,
        handler: resolve('./runtime/server/site-files')
      });

    addComponent({
      name: 'VendaBlocks',
      filePath: resolve('./runtime/components/VendaBlocks')
    });
    addComponent({
      name: 'VendaImage',
      filePath: resolve('./runtime/components/VendaImage')
    });
    addComponent({
      name: 'VendaEdit',
      filePath: resolve('./runtime/components/VendaEdit')
    });
  }
});
