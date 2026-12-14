import { name, type Named } from '@gdp-ts/core';
import { CurrentActor, VendaApi, type UserId } from '@venda/contract';
import {
  canBrowseContent,
  canEditFiles,
  type CanEditFiles
} from '@venda/core/auth';
import {
  bulkMedia,
  createUploadLink,
  importMedia,
  listFolders,
  listMedia,
  mediaUsage,
  removeMedia,
  replaceMedia,
  updateMedia,
  uploadByLink,
  uploadMedia
} from '@venda/core/media';
import { Effect, Option } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner, type DomainServices } from '../infrastructure';

/** The address the request came to, which a file's URL starts with. */
const originOf = (request: HttpServerRequest.HttpServerRequest) =>
  Option.match(HttpServerRequest.toURL(request), {
    onNone: () => '',
    onSome: url => url.origin
  });

type Runner = Effect.Success<typeof domainRunner>;

/** Runs `act` as the signed-in person, once they may edit files. */
const asEditor =
  (run: Runner) =>
  <A, E, R extends DomainServices>(
    act: <U>(
      user: Named<U, UserId>,
      proof: CanEditFiles<U>
    ) => Effect.Effect<A, E, R>
  ) =>
    Effect.flatMap(CurrentActor, actor =>
      run(
        name(actor.userId, user =>
          Effect.flatMap(canEditFiles(user), proof => act(user, proof))
        )
      )
    );

export const MediaHandlers = HttpApiBuilder.group(
  VendaApi,
  'media',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;
    const editor = asEditor(run);

    return handlers.handleAll({
      list: ({ query, request }) => run(listMedia(query, originOf(request))),
      folders: () => run(listFolders),
      bulk: ({ payload }) => editor((_, proof) => bulkMedia(payload, proof)),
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
        editor((_, proof) =>
          updateMedia(params.id, payload, originOf(request), proof)
        ),
      remove: ({ params }) =>
        editor((_, proof) => removeMedia(params.id, proof)),
      import: ({ payload, request }) =>
        Effect.flatMap(CurrentActor, actor =>
          run(
            name(actor.userId, user =>
              importMedia(user, payload, originOf(request))
            )
          )
        ),
      usage: ({ params }) =>
        Effect.flatMap(CurrentActor, actor =>
          run(
            name(actor.userId, user =>
              Effect.flatMap(canBrowseContent(user), proof =>
                mediaUsage(user, params.id, proof)
              )
            )
          )
        ),
      replace: ({ params, query, payload, request }) =>
        editor((_, proof) =>
          replaceMedia(
            params.id,
            { type: query.type, bytes: payload },
            originOf(request),
            proof
          )
        ),
      uploadLink: ({ payload, request }) =>
        editor((user, proof) =>
          createUploadLink(user, payload.folder ?? '', originOf(request), proof)
        )
    });
  })
);

export const MediaUploadHandlers = HttpApiBuilder.group(
  VendaApi,
  'mediaUpload',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handle('put', ({ params, query, payload, request }) =>
      run(
        uploadByLink(
          params.token,
          { name: query.name, type: query.type, bytes: payload },
          originOf(request)
        )
      )
    );
  })
);
