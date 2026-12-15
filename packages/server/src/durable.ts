// A Durable Object's own SQLite in place of D1: one database per site, inside
// the object that serves it (server/server.ts's VendaSite).
import { SqliteClient } from '@effect/sql-sqlite-do';
import { Database } from '@venda/core/database';
import * as DoDrizzle from 'drizzle-orm/effect-sqlite-do';
import { Layer } from 'effect';
import { images } from './cloudflare';
import { inOneTransaction, type Target } from './target';

/** The target for the object holding `storage`. */
export const durableTarget = (storage: DurableObjectStorage): Target => ({
  images,
  database: {
    layer: Layer.provideMerge(
      Layer.effect(Database, DoDrizzle.makeWithDefaults({ storage })),
      SqliteClient.layer({ storage })
    ),
    atomically: inOneTransaction
  }
});
