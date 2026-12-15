import { VendaApi } from '@venda/contract';
import { canBrowseContent, canEditFiles } from '@venda/core/auth';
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
import { domainRunner } from '../infrastructure';
import { withProof } from './proofs';

/** The address the request came to, which a file's URL starts with. */
const originOf = (request: HttpServerRequest.HttpServerRequest) =>
  Option.match(HttpServerRequest.toURL(request), {
    onNone: () => '',
    onSome: url => url.origin
  });

// Uploading and browsing the library are for every signed-in person (a
// contributor needs a file for their entry); changing files, and importing
// one from an address the server fetches, are for administrators and editors.
export const MediaHandlers = HttpApiBuilder.group(
  VendaApi,
  'media',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      list: ({ query, request }) =>
        withProof(run, canBrowseContent, (_user, proof) =>
          listMedia(query, originOf(request), proof)
        ),
      folders: () =>
        withProof(run, canBrowseContent, (_user, proof) => listFolders(proof)),
      bulk: ({ payload }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          bulkMedia(payload, proof)
        ),
      upload: ({ query, payload, request }) =>
        withProof(run, canBrowseContent, user =>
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
        ),
      update: ({ params, payload, request }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          updateMedia(params.id, payload, originOf(request), proof)
        ),
      remove: ({ params }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          removeMedia(params.id, proof)
        ),
      import: ({ payload, request }) =>
        withProof(run, canEditFiles, (user, proof) =>
          importMedia(user, payload, originOf(request), proof)
        ),
      usage: ({ params }) =>
        withProof(run, canBrowseContent, (user, proof) =>
          mediaUsage(user, params.id, proof)
        ),
      replace: ({ params, query, payload, request }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          replaceMedia(
            params.id,
            { type: query.type, bytes: payload },
            originOf(request),
            proof
          )
        ),
      uploadLink: ({ payload, request }) =>
        withProof(run, canEditFiles, (user, proof) =>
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
