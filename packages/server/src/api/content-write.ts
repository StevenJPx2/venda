import { VendaApi } from '@venda/contract';
import {
  canAssignOwner,
  canCreateEntry,
  canEditEntry,
  canPublishEntry,
  isAdministrator
} from '@venda/core/auth';
import {
  assignEntryOwner,
  createEntry,
  createPreview,
  discardWorkingCopy,
  entryHistory,
  entryVersion,
  getSiteDocument,
  getWorkingCopy,
  publishWorkingCopy,
  rebaseWorkingCopy,
  saveSiteFile,
  saveWorkingCopy,
  type CreateInput
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { withNamedProof, withProof } from './proofs';

type Run = Effect.Success<typeof domainRunner>;

/** Creates the entry, then reads it back as its new owner, through the edit proof. */
const create = (run: Run, collection: string, input: CreateInput) =>
  Effect.flatMap(
    withNamedProof(run, collection, canCreateEntry, (user, named, proof) =>
      createEntry(user, named, input, proof)
    ),
    ref =>
      withNamedProof(run, ref, canEditEntry, (user, entry, proof) =>
        getWorkingCopy(user, entry, proof)
      )
  );

export const ContentWriteHandlers = HttpApiBuilder.group(
  VendaApi,
  'contentWrite',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      create: ({ params, payload }) => create(run, params.collection, payload),
      site: () =>
        withProof(run, isAdministrator, (_user, proof) =>
          getSiteDocument(proof)
        ),
      saveSite: ({ payload }) =>
        withProof(run, isAdministrator, (user, admin) =>
          saveSiteFile(user, payload, admin)
        ),
      copy: ({ params }) =>
        withNamedProof(run, params, canEditEntry, getWorkingCopy),
      history: ({ params, query }) =>
        withNamedProof(run, params, canEditEntry, (_user, _entry, proof) =>
          entryHistory(params, query.before, proof)
        ),
      version: ({ params, query }) =>
        withNamedProof(run, params, canEditEntry, (_user, _entry, proof) =>
          entryVersion(params, query.id, proof)
        ),
      preview: ({ params }) =>
        withNamedProof(run, params, canEditEntry, createPreview),
      save: ({ params, payload }) =>
        withNamedProof(run, params, canEditEntry, (user, entry, proof) =>
          saveWorkingCopy(user, entry, payload, proof)
        ),
      discard: ({ params, payload }) =>
        withNamedProof(run, params, canEditEntry, (user, entry, proof) =>
          discardWorkingCopy(user, entry, payload.revision, proof)
        ),
      publish: ({ params, payload }) =>
        withNamedProof(run, params, canPublishEntry, (user, entry, proof) =>
          publishWorkingCopy(user, entry, payload.revision, proof)
        ),
      rebase: ({ params, payload }) =>
        withNamedProof(run, params, canEditEntry, (user, entry, proof) =>
          rebaseWorkingCopy(user, entry, payload.revision, payload.sha, proof)
        ),
      owner: ({ params, payload }) =>
        withNamedProof(run, params, canAssignOwner, (user, entry, proof) =>
          assignEntryOwner(
            user,
            entry,
            payload.revision,
            payload.ownerId,
            proof
          )
        )
    });
  })
);
