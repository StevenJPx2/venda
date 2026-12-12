import { KeyValue, KeyValueError } from '@venda/core/auth';
import { holdsAsync, oneOf } from '@venda/testing';
import { Arbitrary, Effect, Layer, Option, Schema } from 'effect';
import { TestClock } from 'effect/testing';
import { createStorage } from 'unstorage';
import memoryDriver from 'unstorage/drivers/memory';
import { expect, it } from 'vitest';
import { keyValueLayer } from '../src/key-value';

const step = Arbitrary.all({
  op: oneOf(['set', 'get', 'remove', 'wait']),
  key: oneOf(['a', 'b']),
  value: oneOf(['x', 'y', '{"z":1}']),
  seconds: Arbitrary.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 120 }))
  )
});

it('reads back what was set until its time runs out, and nothing once removed', async () => {
  await holdsAsync(
    Arbitrary.array(step, { maxLength: 12 }),
    steps => {
      const storage = createStorage({ driver: memoryDriver() });
      const ttls: number[] = [];
      const mount = {
        getItem: (key: string) => storage.getItem(key),
        removeItem: (key: string) => storage.removeItem(key),
        setItem: (key: string, value: string, options?: { ttl: number }) => {
          ttls.push(options?.ttl ?? 0);

          return storage.setItem(key, value);
        }
      };
      const model = new Map<string, { value: string; until: number }>();
      let now = 0;

      return Effect.runPromise(
        Effect.gen(function* () {
          const kv = yield* KeyValue;

          for (const { op, key, value, seconds } of steps) {
            if (op === 'set') {
              yield* kv.set(key, value, seconds);
              model.set(key, { value, until: now + seconds * 1000 });
              expect(ttls.at(-1)).toBe(Math.max(seconds, 60));
            } else if (op === 'remove') {
              yield* kv.remove(key);
              model.delete(key);
            } else if (op === 'wait') {
              yield* TestClock.adjust(`${seconds} seconds`);
              now += seconds * 1000;
            } else {
              const held = model.get(key);

              expect(Option.getOrUndefined(yield* kv.get(key))).toBe(
                held !== undefined && held.until > now ? held.value : undefined
              );
            }
          }
        }).pipe(
          Effect.provide(Layer.merge(keyValueLayer(mount), TestClock.layer()))
        )
      );
    },
    { runs: 60 }
  );
});

it('names the key it could not reach', async () => {
  const broken = {
    getItem: () => Promise.reject(new Error('down')),
    setItem: () => Promise.reject(new Error('down')),
    removeItem: () => Promise.reject(new Error('down'))
  };

  for (const effect of [
    Effect.flatMap(KeyValue, kv => kv.get('session:1')),
    Effect.flatMap(KeyValue, kv => kv.set('session:1', 'x', 60)),
    Effect.flatMap(KeyValue, kv => kv.remove('session:1'))
  ]) {
    const failure = await Effect.runPromise(
      Effect.flip(Effect.provide(effect, keyValueLayer(broken)))
    );

    expect(failure).toBeInstanceOf(KeyValueError);
    expect(failure.message).toContain('session:1');
    expect(failure.cause).toBeInstanceOf(Error);
  }
});
