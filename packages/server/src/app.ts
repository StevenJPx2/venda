// Composition root: one Venda app per isolate. On first use it migrates the
// database, which holds the content and its index; requests go to the Effect
// API.
import { Owner } from '@venda/core/auth';
import { purgeOldTrash, readStamp } from '@venda/core/content';
import { ImageTransformer, noImageTools, RemoteFiles } from '@venda/core/media';
import { Effect, Layer, ManagedRuntime, Redacted } from 'effect';
import { BuildInfo, toApiHandler } from './api';
import { atomicWritesLayer } from './atomic-writes';
import { limitContentRequest } from './content-limit';
import { decodeServerEnv, type RawEnv } from './env';
import type { DomainServices } from './infrastructure';
import { keyValueLayer, type KeyValueMount } from './key-value';
import { mediaStoreLayer, type MediaMount } from './media-store';
import { mediaResponse } from './media-serve';
import { siteFileResponse } from './site-files';
import { readCache, type ReadsMount } from './read-cache';
import { withStorage } from './storage';
import { fetchRemoteFiles } from './remote-files';
import { migrate, type MigrationFiles, readMigrations } from './migrations';
import type { Target } from './target';

/** The Nitro storage mounts the app reads, the same on every preset. */
export interface Mounts {
  readonly migrations: MigrationFiles;
  readonly keyValue: KeyValueMount;
  readonly media: MediaMount;
  /** Public reads kept between writes (read-cache.ts). */
  readonly reads: ReadsMount;
}

export interface VendaApp {
  fetch(request: Request): Promise<Response>;
  /** The daily job: empties entries 30 days in the trash; how many went. */
  purgeTrash(): Promise<number>;
  /** Closes the database. */
  close(): Promise<void>;
}

// Content is public; sites and CDNs may keep a read for a minute.
const PUBLIC_CACHE = 'public, max-age=60';
// The public reads: published content and the site's settings.
const PUBLIC_READ = /^\/api\/(content\/|site$)/;
// Sites post readers' comments from the browser, so they get a preflight.
const COMMENTS = /^\/api\/content\/[^/]+\/[^/]+\/comments$/;
const COMMENTS_PREFLIGHT = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

/** What one request needs, bound to this isolate's runtime. */
interface FetchDeps {
  readonly media: (request: Request) => Promise<Response | undefined>;
  readonly siteFile: (request: Request) => Promise<Response | undefined>;
  readonly cached: (
    request: Request,
    answer: () => Promise<Response>
  ) => Promise<Response>;
  readonly handler: (request: Request) => Promise<Response>;
}

/** One request: a media file or site file first, then the bounded, cached API. */
async function fetchApp(request: Request, deps: FetchDeps): Promise<Response> {
  const served = await deps.media(request);

  if (served) return served;

  if (
    request.method === 'OPTIONS' &&
    COMMENTS.test(new URL(request.url).pathname)
  )
    return new Response(null, { status: 204, headers: COMMENTS_PREFLIGHT });

  const file = await deps.siteFile(request);

  if (file) return file;

  const bounded = await limitContentRequest(request);

  if (bounded instanceof Response) return bounded;

  const response = await deps.cached(bounded, () => deps.handler(bounded));
  const path = new URL(request.url).pathname;

  if (PUBLIC_READ.test(path))
    // Sites on other origins read these from the browser; no cookies.
    response.headers.set('Access-Control-Allow-Origin', '*');
  if (response.ok && path.startsWith('/api/content/'))
    response.headers.set('Cache-Control', PUBLIC_CACHE);

  return response;
}

async function build(
  target: Target,
  hosted: Mounts,
  env: RawEnv
): Promise<VendaApp> {
  const {
    VENDA_VERSION,
    VENDA_OWNER_EMAIL,
    VENDA_OWNER_PASSWORD,
    VENDA_STORAGE
  } = decodeServerEnv(env);
  const mounts = withStorage(hosted, VENDA_STORAGE);
  const owner = Layer.succeed(Owner, {
    email: VENDA_OWNER_EMAIL,
    password: Redacted.make(VENDA_OWNER_PASSWORD)
  });
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      target.database.layer,
      atomicWritesLayer(target.database).pipe(
        Layer.provide(target.database.layer)
      ),
      keyValueLayer(mounts.keyValue),
      mediaStoreLayer(mounts.media),
      Layer.succeed(ImageTransformer, target.images ?? noImageTools),
      Layer.succeed(RemoteFiles, target.remoteFiles ?? fetchRemoteFiles),
      owner
    )
  );

  await runtime.runPromise(
    migrate(target.database, await readMigrations(mounts.migrations))
  );

  const domain = await runtime.runPromise(Effect.context<DomainServices>());
  const services = Layer.mergeAll(
    Layer.succeed(BuildInfo, { version: VENDA_VERSION ?? 'dev' }),
    Layer.succeedContext(domain)
  );
  const api = toApiHandler(services);
  const cached = readCache(mounts.reads, () => runtime.runPromise(readStamp));

  const deps: FetchDeps = {
    media: request =>
      mediaResponse(request, effect => runtime.runPromise(effect)),
    siteFile: request =>
      siteFileResponse(request, effect => runtime.runPromise(effect)),
    cached,
    handler: request => api.handler(request)
  };

  return {
    fetch: request => fetchApp(request, deps),
    purgeTrash: () => runtime.runPromise(purgeOldTrash),
    async close() {
      await Promise.all([runtime.dispose(), api.dispose()]);
    }
  };
}

export interface AppLoader {
  /** The app, built on first use. */
  readonly load: () => Promise<VendaApp>;
  /** Closes the app if it was built. */
  readonly close: () => Promise<void>;
}

/**
 * The app for this isolate, built on first use: Cloudflare only exposes
 * bindings inside an event. A failed build is not cached, so the next request
 * retries it.
 */
export function appLoader(
  target: Target,
  mounts: () => Mounts,
  readEnv: () => RawEnv
): AppLoader {
  let pending: Promise<VendaApp> | undefined;

  const load = () => {
    pending ??= Promise.resolve()
      .then(() => build(target, mounts(), readEnv()))
      .catch(error => {
        pending = undefined;
        throw error;
      });

    return pending;
  };

  const close = async () => {
    const app = await pending?.catch(() => undefined);

    pending = undefined;
    await app?.close();
  };

  return { load, close };
}
