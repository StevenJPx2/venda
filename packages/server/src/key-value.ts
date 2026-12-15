// The core's KeyValue over the kv storage mount: Workers KV (memory in tests).
import { KeyValue, KeyValueError } from '@venda/core/auth';
import { Clock, Effect, Layer, Option, Predicate, Schema } from 'effect';

/** The parts of a Nitro storage mount the key-value store uses. */
export interface KeyValueMount {
  getItem(key: string): Promise<string | number | boolean | object | null>;
  setItem(key: string, value: string, options?: { ttl: number }): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// Expiry travels with the value: the file driver has no TTL. KV also expires
// keys itself (it needs a TTL of at least 60 seconds).
const Stored = Schema.Struct({
  value: Schema.String,
  expiresAt: Schema.Number
});

const decodeStored = Schema.decodeUnknownOption(Schema.fromJsonString(Stored));
const decodeCount = Schema.decodeUnknownOption(Schema.NumberFromString);

const KV_MIN_TTL_SECONDS = 60;

const failure = (message: string) => (cause: unknown) =>
  new KeyValueError({ message, cause });

const readValue = (mount: KeyValueMount, key: string) =>
  Effect.gen(function* () {
    const raw = yield* Effect.tryPromise({
      try: () => mount.getItem(key),
      catch: failure('Could not read ' + key)
    });
    // unstorage parses JSON values on read; the file driver may hand back the object.
    const stored = decodeStored(
      Predicate.isString(raw) ? raw : JSON.stringify(raw)
    );
    const now = yield* Clock.currentTimeMillis;

    return Option.flatMap(stored, each =>
      each.expiresAt > now ? Option.some(each.value) : Option.none()
    );
  });

const writeValue = (
  mount: KeyValueMount,
  key: string,
  value: string,
  ttlSeconds: number
) =>
  Effect.gen(function* () {
    const expiresAt = (yield* Clock.currentTimeMillis) + ttlSeconds * 1000;
    const ttl = Math.max(ttlSeconds, KV_MIN_TTL_SECONDS);

    yield* Effect.tryPromise({
      try: () =>
        mount.setItem(key, JSON.stringify({ value, expiresAt }), { ttl }),
      catch: failure('Could not write ' + key)
    });
  });

/**
 * One read and one write per increment, inside this isolate: a burst racing
 * across locations can still lose counts, because KV offers no atomic
 * increment and reads may be served from a cache. Counters here are a speed
 * limit, not a hard cap; hard caps live in the database.
 */
const increment = (mount: KeyValueMount, key: string, ttlSeconds: number) =>
  Effect.gen(function* () {
    const current = Option.getOrElse(
      Option.flatMap(yield* readValue(mount, key), decodeCount),
      () => 0
    );
    const count = current + 1;

    yield* writeValue(mount, key, String(count), ttlSeconds);

    return count;
  });

export const keyValueLayer = (mount: KeyValueMount) =>
  Layer.succeed(KeyValue, {
    get: key => readValue(mount, key),
    set: (key, value, ttlSeconds) => writeValue(mount, key, value, ttlSeconds),
    increment: (key, ttlSeconds) => increment(mount, key, ttlSeconds),
    remove: key =>
      Effect.tryPromise({
        try: () => mount.removeItem(key),
        catch: failure('Could not remove ' + key)
      })
  });
