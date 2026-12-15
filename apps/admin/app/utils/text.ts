import type { AdminText, PluginMessages } from '@venda/admin';

interface Tree {
  [key: string]: string | Tree;
}

// vue-i18n reads `content.save` as a path, so flat keys become nested objects.
function nested(messages: Readonly<Record<string, string>>): Tree {
  const root: Tree = {};

  for (const [key, message] of Object.entries(messages)) {
    const parts = key.split('.');
    const leaf = parts.pop() ?? key;
    let node = root;

    for (const part of parts) {
      const next = node[part];
      const child: Tree = next === undefined || isText(next) ? {} : next;

      node[part] = child;
      node = child;
    }

    node[leaf] = message;
  }

  return root;
}

const isText = (value: string | Tree): value is string =>
  typeof value === 'string';

/** The admin's words from @nuxtjs/i18n, with the plugins' messages merged in. */
export function adminText(plugins: ReadonlyArray<PluginMessages>): AdminText {
  const i18n = useNuxtApp().$i18n;

  for (const messages of plugins)
    for (const [locale, entries] of Object.entries(messages))
      i18n.mergeLocaleMessage(locale, nested(entries));

  const has = (key: string) => i18n.te(key) || i18n.te(key, 'en');

  return {
    t: (key, values = {}) => i18n.t(key, values),
    tn: (key, count, values = {}) =>
      i18n.t(key, { count: String(count), ...values }, count),
    or: (key, fallback) => (has(key) ? i18n.t(key) : fallback),
    locale: () => i18n.locale.value
  };
}
