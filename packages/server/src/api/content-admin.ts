// The admin's content reads: collections, entries, search and content
// problems, for the people signed in.
import { VendaApi } from '@venda/contract';
import { canBrowseContent, isAdministrator } from '@venda/core/auth';
import {
  getIndexedEntry,
  listCollections,
  listContentProblems,
  listIndexedEntries,
  listIndexedReferences,
  searchIndexedEntries
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { withProof } from './proofs';

export const AdminContentHandlers = HttpApiBuilder.group(
  VendaApi,
  'adminContent',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      collections: () =>
        withProof(run, canBrowseContent, (_user, proof) =>
          listCollections(proof)
        ),
      entries: ({ params, query }) =>
        withProof(run, canBrowseContent, (user, proof) =>
          listIndexedEntries(user, params.collection, query, proof)
        ),
      search: ({ query }) =>
        withProof(run, canBrowseContent, (user, proof) =>
          searchIndexedEntries(user, query.q, proof)
        ),
      problems: () =>
        withProof(run, isAdministrator, (_user, proof) =>
          listContentProblems(proof)
        ),
      entry: ({ params }) =>
        withProof(run, canBrowseContent, (user, proof) =>
          getIndexedEntry(user, params.collection, params.slug, proof)
        ),
      references: ({ params }) =>
        withProof(run, canBrowseContent, (user, proof) =>
          listIndexedReferences(user, params.collection, params.slug, proof)
        )
    });
  })
);
