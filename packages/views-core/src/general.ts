// Settings → General edits each screen's description in site.ts: the words its
// plugin ships, the site's own words, or none. The list also shows ids that no
// installed screen has, so a typo in one can be seen and removed.
import { SETTINGS_SCREEN, type AdminPage } from '@venda/admin';
import type { SiteSettings } from '@venda/contract';

export type ScreenMode = 'default' | 'own' | 'hidden';

export interface ScreenDraft {
  readonly id: string;
  readonly title: string;
  /** The words the screen's plugin ships; empty for an id no screen has. */
  readonly fallback: string;
  readonly mode: ScreenMode;
  readonly text: string;
  /** No installed screen has this id. */
  readonly stray: boolean;
}

type Described = Pick<AdminPage, 'id' | 'title' | 'description'>;

function draftOf(
  screen: Described,
  screens: SiteSettings['screens']
): ScreenDraft {
  const own = screens[screen.id];
  const base = {
    id: screen.id,
    title: screen.title,
    fallback: screen.description ?? '',
    stray: false
  };

  if (own === undefined) return { ...base, mode: 'default', text: '' };

  return own
    ? { ...base, mode: 'own', text: own }
    : { ...base, mode: 'hidden', text: '' };
}

/** Every screen with a description, then the site's ids that match none. */
export function screenDrafts(
  pages: ReadonlyArray<AdminPage>,
  site: SiteSettings | null
): ScreenDraft[] {
  const screens = site?.screens ?? {};
  const described: Described[] = [
    SETTINGS_SCREEN,
    ...pages.filter(
      page => page.description !== undefined || Object.hasOwn(screens, page.id)
    )
  ];
  const known = new Set(described.map(screen => screen.id));
  const strays = Object.entries(screens).flatMap(([id, text]): ScreenDraft[] =>
    known.has(id)
      ? []
      : [
          {
            id,
            title: id,
            fallback: '',
            mode: text ? 'own' : 'hidden',
            text,
            stray: true
          }
        ]
  );

  return [...described.map(screen => draftOf(screen, screens)), ...strays];
}

/** Settings → General's fields as typed. */
export interface GeneralForm {
  name: string;
  url: string;
  locales: string;
  description: string;
  logo: string;
  social: { label: string; url: string }[];
  accent: string;
  mode: 'light' | 'dark' | 'system';
  /** Paths hidden from search engines, one per line. */
  robots: string;
}

/** A form with nothing in it, until the settings load. */
export const blankForm = (): GeneralForm => ({
  name: '',
  url: '',
  locales: '',
  description: '',
  logo: '',
  social: [],
  accent: '',
  mode: 'system',
  robots: ''
});

/** The form for the settings as site.ts has them. */
export const generalForm = (
  settings: SiteSettings,
  robots: ReadonlyArray<string>
): GeneralForm => ({
  name: settings.name ?? '',
  url: settings.url ?? '',
  locales: settings.locales.join(', '),
  description: settings.description ?? '',
  logo: settings.logo ?? '',
  social: settings.social.map(link => ({ ...link })),
  accent: settings.theme.accent ?? '',
  mode: settings.theme.mode,
  robots: robots.join('\n')
});

/** The request that writes the settings, from the file's SHA they were read at. */
export const siteRequest = (
  sha: string | null,
  form: GeneralForm,
  drafts: ReadonlyArray<ScreenDraft>
) => ({
  payload: {
    baseSha: sha,
    name: form.name,
    url: form.url,
    screens: screensFrom(drafts),
    locales: localesFrom(form.locales),
    description: form.description,
    logo: form.logo,
    // Links half filled in are left out.
    social: form.social.flatMap(link =>
      link.label.trim() && link.url.trim()
        ? [{ label: link.label.trim(), url: link.url.trim() }]
        : []
    ),
    theme: { accent: form.accent.trim() || null, mode: form.mode },
    robots: form.robots.split('\n').flatMap(path => path.trim() || [])
  }
});

/** Locales as typed, like `en, fr`: lowercase, each once, in order. */
const localesFrom = (text: string) => [
  ...new Set(
    text.split(/[\s,]+/).flatMap(locale => locale.trim().toLowerCase() || [])
  )
];

/** What site.ts records for the drafts: own words, or an empty string to hide one. */
export function screensFrom(
  drafts: ReadonlyArray<ScreenDraft>
): Record<string, string> {
  return Object.fromEntries(
    drafts.flatMap(draft => {
      if (draft.mode === 'hidden') return [[draft.id, '']];

      return draft.mode === 'own' && draft.text.trim()
        ? [[draft.id, draft.text.trim()]]
        : [];
    })
  );
}
