// Redirects from site.ts: an old path and where it went. A from ending in /*
// takes every path under it, and a to ending in /* carries the rest over.
import { Schema } from 'effect';

export const REDIRECT_STATUSES = [301, 302, 307, 308] as const;

export class Redirect extends Schema.Class<Redirect>('venda/contract/Redirect')(
  {
    from: Schema.String,
    to: Schema.String,
    status: Schema.Literals(REDIRECT_STATUSES)
  }
) {}

export class RedirectNotFound extends Schema.TaggedError<RedirectNotFound>()(
  'RedirectNotFound',
  { path: Schema.String },
  { httpApiStatus: 404 }
) {}

const prefixOf = (from: string) =>
  from.endsWith('/*') ? from.slice(0, -2) : undefined;

/** Where `to` sends a path whose part under the prefix is `rest`. */
function target(to: string, rest: string) {
  if (!to.endsWith('/*')) return to;

  const base = to.slice(0, -2);

  return rest ? `${base}/${rest}` : base || '/';
}

/** The part of `path` under `prefix`, or undefined when it is not under it. */
function under(prefix: string, path: string) {
  if (path === prefix) return '';

  return path.startsWith(`${prefix}/`)
    ? path.slice(prefix.length + 1)
    : undefined;
}

/**
 * The redirect for `path`, with `to` filled in: one whose from is the path,
 * or else the one with the longest prefix over it.
 */
export function matchRedirect(
  redirects: ReadonlyArray<Redirect>,
  path: string
): Redirect | undefined {
  const exact = redirects.find(each => each.from === path);

  if (exact) return exact;

  let best: { redirect: Redirect; length: number; rest: string } | undefined;

  for (const redirect of redirects) {
    const prefix = prefixOf(redirect.from) ?? '';
    const rest =
      prefixOf(redirect.from) === undefined ? undefined : under(prefix, path);

    if (rest !== undefined && prefix.length >= (best?.length ?? -1))
      best = { redirect, length: prefix.length, rest };
  }

  return best
    ? new Redirect({
        ...best.redirect,
        to: target(best.redirect.to, best.rest)
      })
    : undefined;
}
