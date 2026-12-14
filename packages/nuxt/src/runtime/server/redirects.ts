import { matchRedirect, Redirect } from '@venda/contract';
import { defineEventHandler, getRequestURL, sendRedirect } from 'h3';
import { useRuntimeConfig } from '#imports';

// With `venda.redirects`: a page request whose path site.ts redirects is sent
// on. The list is read again at most once a minute.
const FRESH_MS = 60_000;

let kept: { at: number; redirects: ReadonlyArray<Redirect> } | undefined;

async function redirects(apiBase: string) {
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.redirects;

  const list = await $fetch<ReadonlyArray<typeof Redirect.Encoded>>(
    `${apiBase.replace(/\/+$/, '')}/redirects`
  ).catch(() => []);

  kept = { at: Date.now(), redirects: list.map(each => new Redirect(each)) };

  return kept.redirects;
}

export default defineEventHandler(async event => {
  const url = getRequestURL(event);

  if (event.method !== 'GET' && event.method !== 'HEAD') return;

  if (url.pathname.startsWith('/_') || url.pathname.startsWith('/api/')) return;

  const apiBase = useRuntimeConfig(event).public.venda?.apiBase ?? '';
  const found = apiBase
    ? matchRedirect(await redirects(apiBase), url.pathname)
    : undefined;

  if (found)
    return sendRedirect(event, `${found.to}${url.search}`, found.status);
});
