import { name } from '@gdp-ts/core';
import { CurrentActor, VendaApi } from '@venda/contract';
import { canEditFiles } from '@venda/core/auth';
import {
  bulkMedia,
  listFolders,
  listMedia,
  removeMedia,
  updateMedia,
  uploadMedia
} from '@venda/core/media';
import { Effect, Option } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';

/** The address the request came to, which a file's URL starts with. */
const originOf = (request: HttpServerRequest.HttpServerRequest) =>
  Option.match(HttpServerRequest.toURL(request), {
    onNone: () => '',
    onSome: url => url.origin
  });

export const MediaHandlers = HttpApiBuilder.group(
  VendaApi,
  'media',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      list: ({ query, request }) => run(listMedia(query, originOf(request))),
      folders: () => run(listFolders),
      bulk: ({ payload }) =>
        Effect.flatMap(CurrentActor, actor =>
          run(
            name(actor.userId, user =>
              Effect.flatMap(canEditFiles(user), proof =>
                bulkMedia(payload, proof)
              )
            )
          )
        ),
      upload: ({ query, payload, request }) =>
        Effect.flatMap(CurrentActor, actor =>
          run(
            name(actor.userId, user =>
              uploadMedia(
                user,
                {
                  name: query.name,
                  type: query.type,
                  bytes: payload,
                  folder: query.folder ?? ''
                },
                originOf(request)
              )
            )
          )
        ),
      update: ({ params, payload, request }) =>
        Effect.flatMap(CurrentActor, actor =>
          run(
            name(actor.userId, user =>
              Effect.flatMap(canEditFiles(user), proof =>
                updateMedia(params.id, payload, originOf(request), proof)
              )
            )
          )
        ),
      remove: ({ params }) =>
        Effect.flatMap(CurrentActor, actor =>
          run(
            name(actor.userId, user =>
              Effect.flatMap(canEditFiles(user), proof =>
                removeMedia(params.id, proof)
              )
            )
          )
        )
    });
  })
);
