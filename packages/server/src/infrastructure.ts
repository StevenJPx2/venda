// The services the core's domain code needs from the host, and how a handler
// runs domain code: infrastructure failures (a failing query, an unreachable
// key-value store) are server errors, never a domain answer like "not found".
import { KeyValue, Owner } from '@venda/core/auth';
import { AtomicWrites, Database } from '@venda/core/database';
import { ImageTransformer, MediaStore, RemoteFiles } from '@venda/core/media';
import { Context, Effect } from 'effect';

export type DomainServices =
  | Database
  | AtomicWrites
  | KeyValue
  | Owner
  | MediaStore
  | ImageTransformer
  | RemoteFiles;

/** Captures the domain services once, so handlers can run domain effects with them. */
export const domainRunner = Effect.map(
  Effect.context<DomainServices>(),
  services =>
    <A, E, R extends DomainServices>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(
        Effect.catchTags({
          EffectDrizzleQueryError: Effect.die,
          AtomicWriteError: Effect.die,
          KeyValueError: Effect.die,
          MediaStoreError: Effect.die,
          // Only a write with guards of its own can be refused this way; the
          // handlers that add guards answer it before it gets here.
          GuardRefused: Effect.die
        }),
        Effect.provideContext(
          Context.pick(
            Database,
            AtomicWrites,
            KeyValue,
            Owner,
            MediaStore,
            ImageTransformer,
            RemoteFiles
          )(services)
        )
      )
);
