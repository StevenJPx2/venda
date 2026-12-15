// Settings → Collections: reading, saving, adding and deleting a
// collection's model, for administrators.
import { VendaApi } from '@venda/contract';
import { isAdministrator } from '@venda/core/auth';
import {
  createModel,
  deleteModel,
  getModel,
  saveModel
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { withProof } from './proofs';

export const ModelsHandlers = HttpApiBuilder.group(
  VendaApi,
  'models',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      get: ({ params }) =>
        withProof(run, isAdministrator, (_user, admin) =>
          getModel(params.collection, admin)
        ),
      save: ({ params, payload }) =>
        withProof(run, isAdministrator, (user, admin) =>
          saveModel(user, params.collection, payload, admin)
        ),
      create: ({ payload }) =>
        withProof(run, isAdministrator, (user, admin) =>
          createModel(user, payload, admin)
        ),
      delete: ({ params, payload }) =>
        withProof(run, isAdministrator, (user, admin) =>
          deleteModel(user, params.collection, payload.baseSha, admin)
        )
    });
  })
);
