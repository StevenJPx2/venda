// The simulation's database: one node:sqlite database that every app
// instance shares, as isolates share one D1 database. Each query waits for
// its turn, and a batch waits once and then runs whole, as on D1. Every
// statement is counted against D1's limits.
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { SqliteClient, TypeId } from '@effect/sql-sqlite-node/SqliteClient';
import {
  Context,
  Effect,
  Layer,
  Predicate,
  Schema,
  Semaphore,
  Stream
} from 'effect';
import * as Reactivity from 'effect/reactivity/Reactivity';
import { SqlClient, SqlError, Statement } from 'effect/sql';
import type { Connection } from 'effect/sql/SqlConnection';
import type { DatabaseDriver } from '../../src/target';
import { sqliteDatabase } from '../sqlite';
import type { Simulation } from './simulation';

/** Counts each statement a request runs; D1 bounds both. */
export interface QueryMeter {
  readonly statement: (sql: string, parameters: number) => void;
}

const CONTROL = /^\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\b/i;

// What node:sqlite binds; anything else is a bug in the caller.
const decodeParameters = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Union([
      Schema.Null,
      Schema.Number,
      Schema.BigInt,
      Schema.String,
      Schema.Uint8Array
    ])
  )
);

const decodeValues = Schema.decodeUnknownSync(
  Schema.Array(Schema.Array(Schema.Unknown))
);

function connectionOver(db: DatabaseSync, meter: QueryMeter): Connection {
  const prepared = new Map<string, StatementSync>();
  const prepare = (sql: string) => {
    const known = prepared.get(sql);

    if (known !== undefined) return known;

    const statement = db.prepare(sql);

    prepared.set(sql, statement);

    return statement;
  };
  const attempt = <A>(run: () => A) =>
    Effect.try({
      try: run,
      catch: cause =>
        new SqlError.SqlError({
          reason: SqlError.classifySqliteError(cause, {
            message: 'Failed to execute statement',
            operation: 'execute'
          })
        })
    });
  const rows = (
    statement: StatementSync,
    sql: string,
    params: ReadonlyArray<unknown>
  ) => {
    const values = decodeParameters(params);

    if (!CONTROL.test(sql)) meter.statement(sql, values.length);

    return statement.all(...values);
  };
  const arrays = (sql: string, params: ReadonlyArray<unknown>) => {
    const statement = db.prepare(sql);

    statement.setReturnArrays(true);

    return decodeValues(rows(statement, sql, params));
  };

  return {
    execute: (sql, params, transform) =>
      attempt(() => {
        const found = rows(prepare(sql), sql, params);

        return transform === undefined ? found : transform(found);
      }),
    executeRaw: (sql, params) =>
      attempt(() => {
        const statement = prepare(sql);

        if (statement.columns().length > 0) return rows(statement, sql, params);

        const values = decodeParameters(params);

        meter.statement(sql, values.length);

        return statement.run(...values);
      }),
    executeValues: (sql, params) => attempt(() => arrays(sql, params)),
    executeValuesUnprepared: (sql, params) =>
      attempt(() => arrays(sql, params)),
    executeUnprepared: (sql, params, transform) =>
      attempt(() => {
        const found = rows(db.prepare(sql), sql, params);

        return transform === undefined ? found : transform(found);
      }),
    executeStream: () => Stream.die('executeStream is not simulated')
  };
}

const isSqliteClient = (client: SqlClient.SqlClient): client is SqliteClient =>
  Predicate.hasProperty(client, TypeId);

const gatedClient = Effect.fnUntraced(function* (
  db: DatabaseSync,
  sim: Simulation,
  meter: QueryMeter
) {
  const acquirers = SqlClient.makeSqliteAcquirers({
    connection: Effect.succeed(connectionOver(db, meter)),
    semaphore: yield* Semaphore.make(1),
    isTransaction: () => db.isTransaction
  });
  const turn = (label: string) => Effect.promise(() => sim.turn(label));
  const made = Object.assign(
    yield* SqlClient.make({
      acquirer: Effect.andThen(turn('query'), acquirers.acquirer),
      transactionAcquirer: Effect.andThen(
        turn('batch'),
        acquirers.transactionAcquirer
      ),
      onCommitFailure: acquirers.onCommitFailure,
      compiler: Statement.makeCompilerSqlite(),
      beginTransaction: 'BEGIN IMMEDIATE',
      releaseSavepoint: name => `RELEASE SAVEPOINT ${name}`,
      spanAttributes: []
    }),
    {
      [TypeId]: TypeId,
      config: { filename: ':memory:' },
      backup: () => Effect.die('backup is not simulated'),
      loadExtension: () => Effect.die('loadExtension is not simulated')
    }
  );

  if (!isSqliteClient(made)) return yield* Effect.die('Not a SQLite client');

  return made;
});

/** A driver for one app instance over the shared database. */
export const simulatedDatabase = (
  db: DatabaseSync,
  sim: Simulation,
  meter: QueryMeter
): DatabaseDriver =>
  sqliteDatabase(
    Layer.effectContext(
      Effect.map(gatedClient(db, sim, meter), client =>
        Context.make(SqliteClient, client).pipe(
          Context.add(SqlClient.SqlClient, client)
        )
      )
    ).pipe(Layer.provide(Reactivity.layer))
  );
