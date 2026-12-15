// Cloudflare Workers: the D1 binding named in nitro.config.ts, which holds the
// content as well as everything else, and the Images binding when there is one.
import { D1Client } from '@effect/sql-d1';
import { Database } from '@venda/core/database';
import { env } from 'cloudflare:workers';
import * as D1Drizzle from 'drizzle-orm/effect-d1';
import { Effect, Layer, Option, Predicate, Schema } from 'effect';
import { cloudflareImages } from './images';
import type { Target } from './target';

const D1Binding = Schema.declare(
  (value: unknown): value is D1Database =>
    Predicate.isObject(value) &&
    Predicate.isFunction(value.prepare) &&
    Predicate.isFunction(value.batch)
);

// A missing or misnamed binding fails the build of the app, with the reason.
const decodeBindings = Schema.decodeUnknownEffect(
  Schema.Struct({ VENDA_DB: D1Binding })
);

const client = Layer.unwrap(
  Effect.map(decodeBindings(env), ({ VENDA_DB }) =>
    D1Client.layer({ db: VENDA_DB })
  )
);

const ImagesBindingSchema = Schema.declare(
  (value: unknown): value is ImagesBinding =>
    Predicate.isObject(value) &&
    Predicate.isFunction(value.input) &&
    Predicate.isFunction(value.info)
);

// An install without Images enabled has no binding, and serves images as uploaded.
export const images = Option.getOrUndefined(
  Option.map(
    Schema.decodeUnknownOption(Schema.Struct({ IMAGES: ImagesBindingSchema }))(
      env
    ),
    ({ IMAGES }) => cloudflareImages(IMAGES)
  )
);

export const target: Target = {
  images,
  database: {
    layer: Layer.provideMerge(
      Layer.effect(Database, D1Drizzle.makeWithDefaults({})),
      client
    ),
    atomically: statements =>
      Effect.flatMap(D1Client.D1Client, d1 =>
        Effect.asVoid(d1.batch(statements))
      )
  }
};
