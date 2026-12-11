// A simulated deployment: several app instances (isolates) over one shared
// database and key-value store, with the app's clock and randomness under the
// simulation's control. Requests go through each instance's `fetch`.
import { DatabaseSync } from 'node:sqlite';
import { Option, Schema } from 'effect';
import { createStorage, type Storage } from 'unstorage';
import memoryDriver from 'unstorage/drivers/memory';
import { vi } from 'vitest';
import { appLoader, type AppLoader } from '../../src/app';
import type { KeyValueMount } from '../../src/key-value';
import { migrations, OWNER } from '../support';
import { simulatedDatabase, type QueryMeter } from './database';
import { Simulation } from './simulation';

// D1's limits on Workers Paid.
const MAX_PARAMETERS = 100;
const MAX_QUERIES = 1_000;

// Workers KV is eventually consistent: a location may keep serving a value
// it read for up to a minute after another location changed it.
const KV_STALE_MS = 60_000;

const Refusal = Schema.Struct({
  _tag: Schema.String,
  message: Schema.optional(Schema.String)
});

const decodeRefusal = Schema.decodeUnknownOption(
  Schema.fromJsonString(Refusal)
);

export interface Answer {
  readonly status: number;
  readonly text: string;
  readonly cookie: string | null;
  /** A declared refusal's tag and message, such as `Conflict`. */
  readonly refusal: Option.Option<typeof Refusal.Type>;
}

export interface Call {
  readonly method?: string;
  readonly body?: Schema.Json;
  readonly cookie?: string;
  readonly bearer?: string;
}

/** An answer's JSON body, checked against what the contract promises. */
export const read = <A, I>(schema: Schema.Codec<A, I>, answer: Answer): A =>
  Schema.decodeUnknownSync(Schema.fromJsonString(schema))(answer.text);

/** Native work (hashing, key derivation) counts as its actor running. */
function trackNativeWork(sim: Simulation): () => void {
  const subtle = crypto.subtle;
  const digest = subtle.digest.bind(subtle);
  const importKey = subtle.importKey.bind(subtle);
  const deriveBits = subtle.deriveBits.bind(subtle);
  const replace = (
    name: 'digest' | 'importKey' | 'deriveBits',
    value: (...args: Array<never>) => Promise<ArrayBuffer | CryptoKey>
  ) => Object.defineProperty(subtle, name, { value, configurable: true });

  replace('digest', (...args: Parameters<typeof digest>) =>
    sim.busy(digest(...args))
  );
  replace('importKey', (...args: Parameters<typeof importKey>) =>
    sim.busy(importKey(...args))
  );
  replace('deriveBits', (...args: Parameters<typeof deriveBits>) =>
    sim.busy(deriveBits(...args))
  );

  return () => {
    replace('digest', digest);
    replace('importKey', importKey);
    replace('deriveBits', deriveBits);
  };
}

/** IDs, tokens and salts from the seed. */
function seedRandomness(sim: Simulation): () => void {
  const getRandomValues = crypto.getRandomValues.bind(crypto);
  const randomUUID = crypto.randomUUID.bind(crypto);
  const fill = (array: Uint8Array) => {
    for (let index = 0; index < array.length; index++)
      array[index] = sim.bytes.int(256);

    return array;
  };
  const uuid = () => {
    const hex = [...fill(new Uint8Array(16))].map(byte =>
      byte.toString(16).padStart(2, '0')
    );
    const part = (from: number, to: number) => hex.slice(from, to).join('');

    return `${part(0, 4)}-${part(4, 6)}-4${part(6, 8).slice(1)}-a${part(8, 10).slice(1)}-${part(10, 16)}`;
  };
  const replace = (
    name: 'getRandomValues' | 'randomUUID',
    value: ((array: Uint8Array) => Uint8Array) | (() => string)
  ) => Object.defineProperty(crypto, name, { value, configurable: true });

  replace('getRandomValues', fill);
  replace('randomUUID', uuid);

  return () => {
    replace('getRandomValues', getRandomValues);
    replace('randomUUID', randomUUID);
  };
}

type Stored = Awaited<ReturnType<KeyValueMount['getItem']>>;

/** One instance's view of the shared key-value store. */
function keyValueAt(sim: Simulation, store: Storage): KeyValueMount {
  const seen = new Map<string, { value: Stored; at: number }>();

  return {
    getItem: async key => {
      await sim.turn('kv read');

      const cached = seen.get(key);

      if (
        cached !== undefined &&
        sim.now - cached.at < KV_STALE_MS &&
        sim.random.chance(0.3)
      )
        return cached.value;

      const value = await store.getItem(key);

      seen.set(key, { value, at: sim.now });

      return value;
    },
    setItem: async (key, value, options) => {
      await sim.turn('kv write');
      await store.setItem(key, value, options);
      seen.set(key, { value, at: sim.now });
    },
    removeItem: async key => {
      await sim.turn('kv write');
      await store.removeItem(key);
      seen.set(key, { value: null, at: sim.now });
    }
  };
}

export class World {
  readonly sim: Simulation;
  readonly db = new DatabaseSync(':memory:');
  readonly instances: ReadonlyArray<AppLoader>;
  readonly #queries = new Map<string, number>();
  readonly #restore: ReadonlyArray<() => void>;

  constructor(seed: number, instances = 2) {
    this.sim = new Simulation(seed);

    const store = createStorage({ driver: memoryDriver() });
    const env = {
      VENDA_VERSION: '9.9.9',
      VENDA_OWNER_EMAIL: OWNER.email,
      VENDA_OWNER_PASSWORD: OWNER.password
    };
    // Reading the migration files is the app's own disk work.
    const files = {
      getKeys: () => this.sim.busy(migrations.getKeys()),
      getItem: (key: string) => this.sim.busy(migrations.getItem(key))
    };
    const meter: QueryMeter = {
      statement: (sql, parameters) => this.#count(sql, parameters)
    };

    this.instances = Array.from({ length: instances }, () =>
      appLoader(
        { database: simulatedDatabase(this.db, this.sim, meter) },
        () => ({ migrations: files, keyValue: keyValueAt(this.sim, store) }),
        () => env
      )
    );
    vi.useFakeTimers({ toFake: ['Date'], now: this.sim.now });
    this.sim.onTime = now => vi.setSystemTime(now);
    this.#restore = [trackNativeWork(this.sim), seedRandomness(this.sim)];
  }

  #count(sql: string, parameters: number): void {
    const actor = this.sim.current;
    const count = (this.#queries.get(actor) ?? 0) + 1;

    this.#queries.set(actor, count);

    if (parameters > MAX_PARAMETERS)
      this.sim.fail(`${parameters} parameters in one query: ${sql}`);
    if (count === MAX_QUERIES + 1)
      this.sim.fail(`more than ${MAX_QUERIES} queries in one request`);
  }

  /** One request to one instance, as the current actor. */
  async fetch(
    instance: number,
    path: string,
    call: Call = {}
  ): Promise<Answer> {
    const loader = this.instances[instance];

    if (loader === undefined) throw new Error(`No instance ${instance}`);

    const method = call.method ?? 'GET';
    const headers = new Headers({ host: 'venda.test' });
    const init: RequestInit = { method, headers };

    if (call.cookie !== undefined) headers.set('cookie', call.cookie);
    if (call.bearer !== undefined)
      headers.set('authorization', `Bearer ${call.bearer}`);

    if (call.body !== undefined) {
      headers.set('content-type', 'application/json');
      init.body = JSON.stringify(call.body);
    }

    this.#queries.set(this.sim.current, 0);

    const app = await loader.load();
    const response = await app.fetch(
      new Request(`http://venda.test/api${path}`, init)
    );
    const text = await response.text();

    if (response.status >= 500)
      this.sim.fail(`${method} ${path} answered ${response.status}: ${text}`);

    return {
      status: response.status,
      text,
      cookie: response.headers.getSetCookie()[0]?.split(';')[0] ?? null,
      refusal: decodeRefusal(text)
    };
  }

  async close(): Promise<void> {
    await this.sim.drain();

    for (const restore of this.#restore) restore();

    vi.useRealTimers();
    await Promise.all(this.instances.map(loader => loader.close()));
    this.db.close();
  }
}
