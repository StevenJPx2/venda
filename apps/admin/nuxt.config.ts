// The same-origin admin shell; its screens are build-time plugins. The static
// build is served by @venda/server, never by a second admin server in production.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGES = fileURLToPath(new URL('../../packages', import.meta.url));
// Plugins installed from outside this repository, scanned the same way.
const OUTSIDE = [
  fileURLToPath(new URL('node_modules/venda-plugin-example', import.meta.url))
];

// Nuxt Icon's scan cannot reach the plugin packages: any pattern outside this
// app makes it lose the app's own files. So their icon names are collected here
// and bundled by name.
function packageIcons(): string[] {
  const names = new Set<string>();

  const roots = [
    ...readdirSync(PACKAGES).map(name => join(PACKAGES, name)),
    ...OUTSIDE
  ];

  for (const root of roots) {
    const src = join(root, 'src');

    if (!existsSync(src)) continue;

    for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' }))
      if (/\.(vue|ts)$/.test(file))
        for (const [, icon] of readFileSync(join(src, file), 'utf8').matchAll(
          /\bi-lucide-([a-z0-9-]+)/g
        ))
          names.add(`lucide:${icon}`);
  }

  return [...names].sort();
}

export default defineNuxtConfig({
  compatibilityDate: '2026-09-22',
  devtools: { enabled: true },
  modules: ['@nuxt/ui', '@nuxt/eslint', '@nuxtjs/i18n'],
  css: ['~/assets/main.css'],
  ssr: false,
  buildDir: process.env.VENDA_ADMIN_BUILD_DIR ?? '.nuxt',
  app: {
    baseURL: '/admin/',
    head: {
      script: process.env.VENDA_TRY_RELOAD
        ? [{ src: process.env.VENDA_TRY_RELOAD, defer: true }]
        : []
    }
  },
  nitro: {
    output: { publicDir: process.env.VENDA_ADMIN_OUTPUT_DIR ?? 'dist' }
  },
  // Pre-bundle ProseMirror so UEditor never loads two copies of a keyed plugin
  // (recommended by the Nuxt UI Editor docs).
  // Outside plugins ship TypeScript and Vue source, as the workspace ones do.
  build: { transpile: ['venda-plugin-example'] },
  vite: {
    optimizeDeps: {
      exclude: ['venda-plugin-example'],
      include: [
        '@nuxt/ui > prosemirror-state',
        '@nuxt/ui > prosemirror-transform',
        '@nuxt/ui > prosemirror-model',
        '@nuxt/ui > prosemirror-view',
        '@nuxt/ui > prosemirror-gapcursor'
      ]
    }
  },
  // The admin is static files on the Worker: there is no icon endpoint, and it
  // must not call Iconify's public API at runtime. Icons come from the
  // installed @iconify-json/lucide data, bundled for every name written in the
  // shell (scanned) and in the plugin packages (collected above).
  icon: {
    provider: 'none',
    clientBundle: {
      scan: { globInclude: ['app/**/*.{vue,ts}'] },
      icons: packageIcons()
    }
  },
  ui: {
    theme: {
      colors: [
        'primary',
        'secondary',
        'success',
        'info',
        'warning',
        'error',
        'neutral'
      ]
    }
  },
  // The admin's own words, in the reader's language: the browser's on the first
  // visit, then the one picked in the account menu, kept in a cookie. Plugins'
  // words join at startup (app/utils/text.ts).
  i18n: {
    locales: [
      { code: 'en', language: 'en', name: 'English', file: 'en.json' },
      { code: 'fr', language: 'fr', name: 'Français', file: 'fr.json' }
    ],
    defaultLocale: 'en',
    strategy: 'no_prefix',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'venda_admin_language',
      fallbackLocale: 'en'
    }
  },
  typescript: { strict: true, typeCheck: true }
});
