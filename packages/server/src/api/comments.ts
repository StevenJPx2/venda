import { VendaApi } from '@venda/contract';
import { canModerateComments } from '@venda/core/auth';
import {
  deleteComment,
  listComments,
  listPublicComments,
  postComment,
  setCommentStatus
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { clientAddress } from './address';
import { withProof } from './proofs';

export const CommentsHandlers = HttpApiBuilder.group(
  VendaApi,
  'comments',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      list: ({ params }) => run(listPublicComments(params)),
      post: ({ params, payload }) =>
        Effect.flatMap(clientAddress, from =>
          run(postComment(params, payload, from))
        )
    });
  })
);

export const ModerationHandlers = HttpApiBuilder.group(
  VendaApi,
  'moderation',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      list: ({ query }) =>
        withProof(run, canModerateComments, (_user, proof) =>
          listComments(query.status, query.before, proof)
        ),
      set: ({ params, payload }) =>
        withProof(run, canModerateComments, (_user, proof) =>
          setCommentStatus(params.id, payload.status, proof)
        ),
      remove: ({ params }) =>
        withProof(run, canModerateComments, (_user, proof) =>
          deleteComment(params.id, proof)
        )
    });
  })
);
