// With `venda.sitemap`: /sitemap.xml and /robots.txt come from the Venda API.
import { defineEventHandler, getRequestURL, proxyRequest } from 'h3';
import { useRuntimeConfig } from '#imports';

export default defineEventHandler(event => {
  const apiBase = (useRuntimeConfig(event).public.venda?.apiBase ?? '').replace(
    /\/+$/,
    ''
  );

  return proxyRequest(event, `${apiBase}${getRequestURL(event).pathname}`);
});
