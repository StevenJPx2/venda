// The HTTP API: @venda/contract's endpoints, implemented by the core.
import { HealthStatus, VendaApi } from '@venda/contract';
import {
  getPublished,
  getRedirect,
  getRedirects,
  getSite,
  listPublished,
  listReferences,
  readPreview
} from '@venda/core/content';
import { Context, Effect, Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import {
  AuthenticationLive,
  AuthHandlers,
  InvitationsHandlers,
  TokensHandlers,
  UsersHandlers
} from './api/accounts';
import { AdminContentHandlers } from './api/content-admin';
import { ContentFilesHandlers } from './api/content-files';
import { ContentLifecycleHandlers } from './api/content-lifecycle';
import { ContentWriteHandlers } from './api/content-write';
import { MediaHandlers, MediaUploadHandlers } from './api/media';
import { ModelsHandlers } from './api/models';
import { CommentsHandlers, ModerationHandlers } from './api/comments';
import { domainRunner, type DomainServices } from './infrastructure';

export class BuildInfo extends Context.Service<
  BuildInfo,
  { readonly version: string }
>()('venda/server/BuildInfo') {}

const SystemHandlers = HttpApiBuilder.group(
  VendaApi,
  'system',
  Effect.fn(function* (handlers) {
    const { version } = yield* BuildInfo;

    return handlers.handleAll({
      health: () => Effect.succeed(new HealthStatus({ ok: true, version }))
    });
  })
);

const ContentHandlers = HttpApiBuilder.group(
  VendaApi,
  'content',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      site: () => run(getSite),
      redirects: () => run(getRedirects),
      redirect: ({ query }) => run(getRedirect(query.path)),
      list: ({ params, query }) => run(listPublished(params.collection, query)),
      get: ({ params, query }) =>
        run(getPublished(params.collection, params.slug, query)),
      references: ({ params }) =>
        run(listReferences(params.collection, params.slug)),
      preview: ({ params }) => run(readPreview(params.token))
    });
  })
);

/** The contract's routes; the composition root provides `BuildInfo` and the domain services. */
const ApiRoutes = HttpApiBuilder.layer(VendaApi).pipe(
  Layer.provide([
    SystemHandlers,
    ContentHandlers,
    CommentsHandlers,
    ModerationHandlers,
    AdminContentHandlers,
    ContentWriteHandlers,
    ContentFilesHandlers,
    ContentLifecycleHandlers,
    ModelsHandlers,
    MediaHandlers,
    MediaUploadHandlers,
    AuthHandlers,
    UsersHandlers,
    InvitationsHandlers,
    TokensHandlers
  ]),
  Layer.provide(AuthenticationLive),
  Layer.provide(HttpServer.layerServices)
);

/** A Web `fetch` handler for the routes, for hosts that are not Effect programs. */
export const toApiHandler = (
  services: Layer.Layer<BuildInfo | DomainServices>
) => HttpRouter.toWebHandler(ApiRoutes.pipe(Layer.provide(services)));
