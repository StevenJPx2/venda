// Prints settings files in one canonical form, which their readers parse back
// to the same data: plain identifiers unquoted, single-quoted strings, two
// spaces of indent. Comments in the file are not kept.
import { Predicate } from 'effect';
import type { ModelInput } from './model';
import type { SiteSettings } from './site';

/** Plain data, where an unset optional value is left out. */
type Printable =
  | string
  | number
  | boolean
  | null
  | undefined
  | ReadonlyArray<Printable>
  | { readonly [key: string]: Printable };

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

const quote = (text: string) =>
  `'${JSON.stringify(text).slice(1, -1).replaceAll("'", "\\'")}'`;

const key = (name: string) => (IDENTIFIER.test(name) ? name : quote(name));

function printValue(value: Printable, indent: string): string {
  if (Predicate.isString(value)) return quote(value);

  if (
    value === null ||
    value === undefined ||
    Predicate.isNumber(value) ||
    Predicate.isBoolean(value)
  )
    return String(value);

  const inner = `${indent}  `;

  if (Array.isArray(value))
    return value.length === 0
      ? '[]'
      : `[\n${value.map(item => inner + printValue(item, inner)).join(',\n')}\n${indent}]`;

  const entries = Object.entries(value).filter(
    (entry): entry is [string, Exclude<Printable, undefined>] =>
      entry[1] !== undefined
  );

  return entries.length === 0
    ? '{}'
    : `{\n${entries.map(([name, item]) => `${inner}${key(name)}: ${printValue(item, inner)}`).join(',\n')}\n${indent}}`;
}

/** The `config.ts` that declares this model. */
export function printCollectionConfig(model: ModelInput): string {
  return `import { defineCollection } from 'venda';\n\nexport default defineCollection(${printValue(model, '')});\n`;
}

/** The `site.ts` that declares these settings, leaving out unset ones. */
export function printSiteConfig(settings: SiteSettings): string {
  const { screens } = settings;
  const defined: Printable = {
    name: settings.name,
    url: settings.url,
    description: settings.description,
    logo: settings.logo,
    screens: screens && Object.keys(screens).length ? screens : undefined,
    locales: settings.locales,
    social: settings.social,
    theme: settings.theme,
    robots: settings.robots,
    redirects: settings.redirects
  };

  return `import { defineSite } from 'venda';\n\nexport default defineSite(${printValue(defined, '')});\n`;
}
