// Settings → Collections: reading, saving, adding and deleting a
// collection's model, for administrators.
import { VendaApi } from '@venda/contract';
import {
  createModel,
  deleteModel,
  getModel,
  saveModel
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { asAdministrator } from './content-write';

export const ModelsHandlers = HttpApiBuilder.group(
  VendaApi,
  'models',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      get: ({ params }) =>
        asAdministrator(run, (_user, admin) =>
          getModel(params.collection, admin)
        ),
      save: ({ params, payload }) =>
        asAdministrator(run, (user, admin) =>
          saveModel(user, params.collection, payload, admin)
        ),
      create: ({ payload }) =>
        asAdministrator(run, (user, admin) =>
          createModel(user, payload, admin)
        ),
      delete: ({ params, payload }) =>
        asAdministrator(run, (user, admin) =>
          deleteModel(user, params.collection, payload.baseSha, admin)
        )
    });
  })
);
