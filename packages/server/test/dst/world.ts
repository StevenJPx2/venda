// A simulated deployment: several app instances (isolates) over one shared
// database and key-value store, with the app's clock and randomness under the
// simulation's control. Requests go through each instance's `fetch`.
import { promises as disk } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { InvalidMedia } from '@venda/contract';
import type { ImageTools, RemoteFiles } from '@venda/core/media';
import { Effect, Option, Schema } from 'effect';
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
  readonly etag: string | null;
}

/** The request's headers, from the call's cookie, range, token and address. */
function headersOf(call: Call) {
  const headers = new Headers({ host: 'venda.test' });
  const values = [
    ['cookie', call.cookie],
    ['range', call.range],
    ['if-none-match', call.ifNoneMatch],
    ['authorization', call.bearer && `Bearer ${call.bearer}`],
    ['cf-connecting-ip', call.ip],
    // The simulated deployment sits behind a proxy, which forwards the
    // reader's address; off Workers that is the header counted by.
    ['x-forwarded-for', call.ip]
  ] as const;

  for (const [header, value] of values)
    if (value !== undefined) headers.set(header, value);

  return headers;
}

export interface Call {
  readonly method?: string;
  readonly body?: Schema.Json;
  /** A raw body, sent as a file is. */
  readonly bytes?: Uint8Array<ArrayBuffer>;
  readonly cookie?: string;
  /** A Range header, as a video player sends: `bytes=0-99`. */
  readonly range?: string;
  /** An If-None-Match header: the ETag a cache holds. */
  readonly ifNoneMatch?: string;
  readonly bearer?: string;
  /** The reader's address, as Cloudflare passes it on. */
  readonly ip?: string;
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

/** The CLI's disk work counts as its actor running. */
function trackDisk(sim: Simulation): () => void {
  const readFile = disk.readFile.bind(disk);
  const writeFile = disk.writeFile.bind(disk);
  const readdir = disk.readdir.bind(disk);
  const mkdir = disk.mkdir.bind(disk);
  const rm = disk.rm.bind(disk);
  const replace = <R>(
    name: 'readFile' | 'writeFile' | 'readdir' | 'mkdir' | 'rm',
    value: (...args: Array<never>) => Promise<R>
  ) => {
    Object.defineProperty(disk, name, { value, configurable: true });
    // `node:fs/promises` imports see the change too.
    syncBuiltinESMExports();
  };

  replace('readFile', (...args: Parameters<typeof readFile>) =>
    sim.busy(readFile(...args))
  );
  replace('writeFile', (...args: Parameters<typeof writeFile>) =>
    sim.busy(writeFile(...args))
  );
  replace('readdir', (...args: Parameters<typeof readdir>) =>
    sim.busy(readdir(...args))
  );
  replace('mkdir', (...args: Parameters<typeof mkdir>) =>
    sim.busy(mkdir(...args))
  );
  replace('rm', (...args: Parameters<typeof rm>) => sim.busy(rm(...args)));

  return () => {
    replace('readFile', readFile);
    replace('writeFile', writeFile);
    replace('readdir', readdir);
    replace('mkdir', mkdir);
    replace('rm', rm);
  };
}

// The CLI's HTTP client keeps the first `fetch` it sees, so one stays in
// place and sends to whichever world is running.
const realFetch = globalThis.fetch;
let route: ((request: Request) => Promise<Response>) | null = null;

globalThis.fetch = (input, init) =>
  route === null ? realFetch(input, init) : route(new Request(input, init));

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

/**
 * Images as the binding would make them, in words: the version asked for, the
 * original's length, and a random stamp, so a version made twice shows. Every
 * image reads as 1600 by 900.
 */
const simulatedImages = (sim: Simulation): ImageTools => ({
  transform: (bytes, variant) =>
    Effect.sync(() =>
      Option.some(
        new TextEncoder().encode(
          `${variant.width ?? 0}x${variant.height ?? 0} ${variant.format} q${variant.quality} of ${bytes.byteLength} #${sim.random.int(1_000_000_000)}`
        )
      )
    ),
  size: () => Effect.succeed(Option.some({ width: 1600, height: 900 }))
});

/**
 * The web as imports see it: `https://files.test/<name>.png` is an image and
 * `<name>.txt` is text, each holding `remote <path>`; anything else is missing.
 */
const simulatedWeb: RemoteFiles['Service'] = {
  fetch: url => {
    const type = url.pathname.endsWith('.png')
      ? 'image/png'
      : url.pathname.endsWith('.txt')
        ? 'text/plain'
        : undefined;

    return url.host === 'files.test' && type
      ? Effect.succeed({
          name: url.pathname.slice(1),
          type,
          bytes: new TextEncoder().encode(`remote ${url.pathname}`)
        })
      : Effect.fail(new InvalidMedia({ message: 'The address answered 404' }));
  }
};

export class World {
  readonly sim: Simulation;
  readonly db = new DatabaseSync(':memory:');
  readonly instances: ReadonlyArray<AppLoader>;
  readonly #queries = new Map<string, number>();
  readonly #restore: ReadonlyArray<() => void>;
  readonly #folders: Array<string> = [];

  constructor(seed: number, instances = 2) {
    this.sim = new Simulation(seed);

    const store = createStorage({ driver: memoryDriver() });
    // The media bucket, shared by every instance as R2 is.
    const media = createStorage({ driver: memoryDriver() });
    const env = {
      VENDA_VERSION: '9.9.9',
      VENDA_OWNER_EMAIL: OWNER.email,
      VENDA_OWNER_PASSWORD: OWNER.password,
      // Half the seeds name the reads store in VENDA_STORAGE, as an install may.
      VENDA_STORAGE:
        seed % 2 === 0 ? '{"reads":{"driver":"memory"}}' : undefined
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
        {
          database: simulatedDatabase(this.db, this.sim, meter),
          images: simulatedImages(this.sim),
          remoteFiles: simulatedWeb
        },
        () => ({
          migrations: files,
          keyValue: keyValueAt(this.sim, store),
          media,
          // Each isolate keeps its own reads, as Workers' memory does.
          reads: createStorage({ driver: memoryDriver() })
        }),
        () => env
      )
    );
    vi.useFakeTimers({ toFake: ['Date'], now: this.sim.now });
    this.sim.onTime = now => vi.setSystemTime(now);
    this.#restore = [
      trackNativeWork(this.sim),
      seedRandomness(this.sim),
      trackDisk(this.sim)
    ];
    route = request =>
      this.#serve(this.sim.random.int(this.instances.length), request);
  }

  /** Sets the app's clock, as time passing does between steps. */
  setNow(at: number): void {
    this.sim.now = at;
    this.sim.onTime(at);
  }

  /** Moves the app's clock on, where a wait is the point: a kept key-value read gone stale, an upload link lapsing. */
  advance(by: number): void {
    this.setNow(this.sim.now + by);
  }

  /** The daily task, on one instance: empties entries 30 days in the trash. */
  async purgeTrash(): Promise<number> {
    const loader = this.instances[0];

    if (loader === undefined) throw new Error('No instance 0');

    return (await loader.load()).purgeTrash();
  }

  /** An empty folder for the current actor, removed when the world closes. */
  async folder(): Promise<string> {
    const made = await this.sim.busy(
      disk.mkdtemp(join(tmpdir(), 'venda-dst-'))
    );

    this.#folders.push(made);

    return made;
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

  /** A request as the current actor; a server error fails the run. */
  async #serve(instance: number, request: Request): Promise<Response> {
    const loader = this.instances[instance];

    if (loader === undefined) throw new Error(`No instance ${instance}`);

    this.#queries.set(this.sim.current, 0);

    const response = await (await loader.load()).fetch(request);

    if (response.status >= 500)
      this.sim.fail(
        `${request.method} ${request.url} answered ${response.status}: ${await response.clone().text()}`
      );

    return response;
  }

  /** One request to one instance, as the current actor. */
  async fetch(
    instance: number,
    path: string,
    call: Call = {}
  ): Promise<Answer> {
    const method = call.method ?? 'GET';
    const headers = headersOf(call);
    const init: RequestInit = { method, headers };

    if (call.body !== undefined) {
      headers.set('content-type', 'application/json');
      init.body = JSON.stringify(call.body);
    }

    if (call.bytes !== undefined) {
      headers.set('content-type', 'application/octet-stream');
      init.body = call.bytes;
    }

    const response = await this.#serve(
      instance,
      new Request(`http://venda.test/api${path}`, init)
    );
    const text = await response.text();

    return {
      status: response.status,
      text,
      cookie: response.headers.getSetCookie()[0]?.split(';')[0] ?? null,
      refusal: decodeRefusal(text),
      etag: response.headers.get('etag')
    };
  }

  async close(): Promise<void> {
    await this.sim.drain();
    route = null;

    for (const restore of this.#restore) restore();

    await Promise.all(
      this.#folders.map(folder => disk.rm(folder, { recursive: true }))
    );

    vi.useRealTimers();
    await Promise.all(this.instances.map(loader => loader.close()));
    this.db.close();
  }
}
