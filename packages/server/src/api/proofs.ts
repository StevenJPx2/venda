// One way handlers run domain code as the signed-in person, once a proof
// check has passed: the actor and the values the check binds are named
// inside the domain run, so a proof can only reach the call it was made for.
import { name, type Named, type Proof } from '@gdp-ts/core';
import { type Actor, CurrentActor, type UserId } from '@venda/contract';
import { Effect } from 'effect';
import { domainRunner, type DomainServices } from '../infrastructure';

type Runner = Effect.Success<typeof domainRunner>;

/** Runs `act` for the signed-in person, named, with the actor at hand. */
export const withActor = <A, E>(
  run: Runner,
  act: <U>(
    user: Named<U, UserId>,
    actor: Actor
  ) => Effect.Effect<A, E, DomainServices>
) =>
  Effect.flatMap(CurrentActor, actor =>
    run(name(actor.userId, user => act(user, actor)))
  );

/** Runs `act` once `check` has proved the signed-in person. */
export const withProof = <A, E, X, Kind extends string>(
  run: Runner,
  check: <U>(
    user: Named<U, UserId>,
    actor: Actor
  ) => Effect.Effect<Proof<Kind, [U]>, X, DomainServices>,
  act: <U>(
    user: Named<U, UserId>,
    proof: Proof<Kind, [U]>
  ) => Effect.Effect<A, E, DomainServices>
) =>
  withActor(run, (user, actor) =>
    Effect.flatMap(check(user, actor), proof => act(user, proof))
  );

/** Runs `act` once `check` has proved the signed-in person for one named thing. */
export const withNamedProof = <A, E, X, T, Kind extends string>(
  run: Runner,
  target: T,
  check: <U, K>(
    user: Named<U, UserId>,
    named: Named<K, T>
  ) => Effect.Effect<Proof<Kind, [U, K]>, X, DomainServices>,
  act: <U, K>(
    user: Named<U, UserId>,
    named: Named<K, T>,
    proof: Proof<Kind, [U, K]>
  ) => Effect.Effect<A, E, DomainServices>
) =>
  Effect.flatMap(CurrentActor, actor =>
    run(
      name(actor.userId, target, (user, named) =>
        Effect.flatMap(check(user, named), proof => act(user, named, proof))
      )
    )
  );
