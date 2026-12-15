import {
  ContentFile,
  FileNotFound,
  FilesImported,
  FileRevision,
  FilesWritten,
  FileText,
  VendaApi
} from '@venda/contract';
import { canEditFiles, isAdministrator } from '@venda/core/auth';
import {
  importFiles,
  listFiles,
  listRevisions,
  pushFiles,
  readFile,
  revisionText
} from '@venda/core/content';
import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { domainRunner } from '../infrastructure';
import { withProof } from './proofs';

/** A file's text, or FileNotFound when there is none. */
const textOf = (
  path: string,
  file: { readonly text: string; readonly sha: string } | null
) =>
  file === null
    ? Effect.fail(new FileNotFound({ path }))
    : Effect.succeed(new FileText({ path, ...file }));

export const ContentFilesHandlers = HttpApiBuilder.group(
  VendaApi,
  'files',
  Effect.fn(function* (handlers) {
    const run = yield* domainRunner;

    return handlers.handleAll({
      list: () =>
        withProof(run, canEditFiles, (_user, proof) =>
          Effect.map(listFiles(proof), files =>
            files.map(file => new ContentFile(file))
          )
        ),
      read: ({ query }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          Effect.flatMap(readFile(query.path, proof), file =>
            textOf(query.path, file)
          )
        ),
      revisions: ({ query }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          Effect.map(listRevisions(query.path, query.before, proof), rows =>
            rows.map(row => new FileRevision(row))
          )
        ),
      revision: ({ query }) =>
        withProof(run, canEditFiles, (_user, proof) =>
          Effect.flatMap(revisionText(query.path, query.sha, proof), text =>
            textOf(query.path, text === null ? null : { text, sha: query.sha })
          )
        ),
      write: ({ payload }) =>
        withProof(run, canEditFiles, (user, proof) =>
          Effect.map(
            pushFiles(user, payload.message, payload.changes, proof),
            files => new FilesWritten({ files })
          )
        ),
      import: ({ payload }) =>
        withProof(run, isAdministrator, (user, proof) =>
          Effect.map(
            importFiles(user, payload.files, proof),
            counts => new FilesImported(counts)
          )
        )
    });
  })
);
