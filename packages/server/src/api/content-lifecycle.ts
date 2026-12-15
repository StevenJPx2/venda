// Entry lifecycle in the admin: publish, unpublish, trash and restore,
// each checked against the signed-in person.
import { VendaApi } from '@venda/contract';
import {
  canBrowseContent,
  canPublishEntry,
  isAdministrator
} from '@venda/core/auth';
import {
  emptyTrash,
  listTrash,
  restoreEntry,
  setEntryVisibility,
  trashEntry
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { withNamedProof, withProof } from './proofs';

export const ContentLifecycleHandlers = HttpApiBuilder.group(
  VendaApi,
  'contentLifecycle',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      unpublish: ({ params, payload }) =>
        withNamedProof(run, params, canPublishEntry, (user, entry, proof) =>
          setEntryVisibility(user, entry, payload, 'draft', proof)
        ),
      republish: ({ params, payload }) =>
        withNamedProof(run, params, canPublishEntry, (user, entry, proof) =>
          setEntryVisibility(user, entry, payload, 'published', proof)
        ),
      trash: ({ params, payload }) =>
        withNamedProof(run, params, canPublishEntry, (user, entry, proof) =>
          trashEntry(user, entry, payload, proof)
        ),
      restore: ({ params, payload }) =>
        withNamedProof(run, params, canPublishEntry, (user, entry, proof) =>
          restoreEntry(user, entry, payload.revision, proof)
        ),
      listTrash: ({ query }) =>
        withProof(run, canBrowseContent, (user, proof) =>
          listTrash(user, query.cursor, proof)
        ),
      emptyTrash: ({ payload }) =>
        withProof(run, isAdministrator, (_user, proof) =>
          Effect.map(emptyTrash(payload.before, proof), purged => ({ purged }))
        )
    });
  })
);
