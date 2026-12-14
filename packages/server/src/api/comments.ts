import { name } from '@gdp-ts/core';
import { CurrentActor, VendaApi, type UserId } from '@venda/contract';
import { canModerateComments } from '@venda/core/auth';
import {
  deleteComment,
  listComments,
  listPublicComments,
  postComment,
  setCommentStatus
} from '@venda/core/content';
import type { Named } from '@gdp-ts/core';
import { Effect } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner, type DomainServices } from '../infrastructure';
import type { CanModerateComments } from '@venda/core/auth';

// The reader's address, as Cloudflare sees it; posts are counted per address.
const address = Effect.map(
  HttpServerRequest.HttpServerRequest,
  request => request.headers['cf-connecting-ip'] ?? 'unknown'
);

export const CommentsHandlers = HttpApiBuilder.group(
  VendaApi,
  'comments',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      list: ({ params }) => run(listPublicComments(params)),
      post: ({ params, payload }) =>
        Effect.flatMap(address, from => run(postComment(params, payload, from)))
    });
  })
);

export const ModerationHandlers = HttpApiBuilder.group(
  VendaApi,
  'moderation',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;
    const asModerator = <A, E>(
      action: <U>(
        user: Named<U, UserId>,
        proof: CanModerateComments<U>
      ) => Effect.Effect<A, E, DomainServices>
    ) =>
      Effect.flatMap(CurrentActor, actor =>
        run(
          name(actor.userId, user =>
            Effect.flatMap(canModerateComments(user), proof =>
              action(user, proof)
            )
          )
        )
      );

    return handlers.handleAll({
      list: ({ query }) =>
        asModerator((_user, proof) =>
          listComments(query.status, query.before, proof)
        ),
      set: ({ params, payload }) =>
        asModerator((_user, proof) =>
          setCommentStatus(params.id, payload.status, proof)
        ),
      remove: ({ params }) =>
        asModerator((_user, proof) => deleteComment(params.id, proof))
    });
  })
);
