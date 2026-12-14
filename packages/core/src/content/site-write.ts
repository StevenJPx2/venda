// Settings → General: the administrator edits `site.ts`, written like any
// file (files.ts) and refused if it changed since it was read. The index
// takes the new settings in the same write.
import type { Named } from '@gdp-ts/core';
import {
  InvalidContent,
  SiteDocument,
  type SiteChanges,
  type UserId
} from '@venda/contract';
import {
  printSiteConfig,
  readSiteConfig,
  siteFrom,
  type Json,
  type SiteSettings
} from '@venda/content';
import { Effect, Option, Result, Schema } from 'effect';
import type { IsAdministrator } from '../auth/proofs/is-administrator';
import { authorOf } from './author';
import { fileAt, writeModelFree } from './files';
import { publicSite, redirectsOf, SITE_PATH } from './site';

/** site.ts as it is now, and its SHA; no settings while it does not exist. */
const siteFile = Effect.gen(function* () {
  const file = Option.getOrNull(yield* fileAt(SITE_PATH));
  const settings: SiteSettings =
    file === null
      ? {}
      : yield* readSiteConfig(SITE_PATH, file.text).pipe(
          Effect.mapError(
            error => new InvalidContent({ message: error.message })
          )
        );

  return { settings, sha: file?.sha ?? null };
});

export const getSiteDocument = <A>(_admin: IsAdministrator<A>) =>
  Effect.map(
    siteFile,
    ({ settings, sha }) =>
      new SiteDocument({
        settings: publicSite(settings),
        redirects: redirectsOf(settings),
        robots: settings.robots ?? [],
        sha
      })
  );

/** A changed text: trimmed, or gone when blank; unchanged when not sent. */
const textOf = (sent: string | null | undefined, now: string | undefined) =>
  sent === undefined ? now : sent?.trim() || undefined;

/** A changed list: gone when empty; unchanged when not sent. */
const listOf = <T>(
  sent: ReadonlyArray<T> | undefined,
  now: ReadonlyArray<T> | undefined
) => {
  const list = sent ?? now;

  return list?.length ? list : undefined;
};

/** The theme to keep: only what differs from the defaults. */
function themeOf(sent: SiteChanges['theme'], now: SiteSettings['theme']) {
  if (sent === undefined) return now;

  const accent = sent.accent?.trim() || undefined;
  const mode = sent.mode === 'system' ? undefined : sent.mode;

  // Unset keys are left out: undefined is not JSON.
  if (accent && mode) return { accent, mode };

  if (accent) return { accent };

  return mode ? { mode } : undefined;
}

// A redirect's status is left out when it is the default.
const redirectsIn = (sent: SiteChanges['redirects']) =>
  sent?.map(({ from, to, status }) =>
    status === 301 ? { from, to } : { from, to, status }
  );

const toJson = Schema.decodeUnknownSync(Schema.Json);

/** The settings to write, the changes over the file's: blank values are left out, so the file stays minimal. */
function settingsOf(now: SiteSettings, changes: SiteChanges): Json {
  const screens = changes.screens ?? now.screens;
  const settings = {
    name: textOf(changes.name, now.name),
    url: textOf(changes.url, now.url),
    description: textOf(changes.description, now.description),
    logo: textOf(changes.logo, now.logo),
    screens: screens && Object.keys(screens).length ? screens : undefined,
    locales: listOf(changes.locales, now.locales),
    social: listOf(changes.social, now.social),
    theme: themeOf(changes.theme, now.theme),
    robots: listOf(changes.robots, now.robots),
    redirects: listOf(redirectsIn(changes.redirects), now.redirects)
  };

  return toJson(
    Object.fromEntries(
      Object.entries(settings).filter(([, value]) => value !== undefined)
    )
  );
}

export const saveSiteFile = <A>(
  user: Named<A, UserId>,
  input: SiteChanges,
  admin: IsAdministrator<A>
) =>
  Effect.gen(function* () {
    const now = yield* siteFile;
    const settings = siteFrom(settingsOf(now.settings, input));

    if (Result.isFailure(settings))
      return yield* new InvalidContent({ message: settings.failure });

    yield* writeModelFree(
      [
        {
          path: SITE_PATH,
          text: printSiteConfig(settings.success),
          baseSha: input.baseSha
        }
      ],
      {
        author: yield* authorOf(user.value),
        message: 'Update site settings',
        mode: 'strict'
      }
    ).pipe(Effect.catchTag('EntryTrashed', Effect.die));

    return yield* getSiteDocument(admin);
  });
