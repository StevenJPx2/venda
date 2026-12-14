// Where the app keeps sessions, media and kept reads, when an install wants
// other stores than nitro.config.ts's (Workers KV, R2 and memory).
// VENDA_STORAGE names a driver for any of the three mounts, as JSON:
//   { "media": { "driver": "cloudflare-kv-binding", "binding": "VENDA_KV", "base": "media" } }
// puts media in Workers KV, for an account without R2. docs/storage.md lists
// the drivers.
import { Schema } from 'effect';
import { createStorage } from 'unstorage';
import kvBinding from 'unstorage/drivers/cloudflare-kv-binding';
import kvHttp from 'unstorage/drivers/cloudflare-kv-http';
import r2Binding from 'unstorage/drivers/cloudflare-r2-binding';
import memory from 'unstorage/drivers/memory';
import type { KeyValueMount } from './key-value';
import type { MediaMount } from './media-store';
import type { ReadsMount } from './read-cache';

interface Stores {
  readonly keyValue: KeyValueMount;
  readonly media: MediaMount;
  readonly reads: ReadsMount;
}

const base = Schema.optionalKey(Schema.String);

const Driver = Schema.Union([
  Schema.Struct({
    driver: Schema.Literal('cloudflare-kv-binding'),
    binding: Schema.String,
    base
  }),
  Schema.Struct({
    driver: Schema.Literal('cloudflare-r2-binding'),
    binding: Schema.String,
    base
  }),
  // Workers KV through Cloudflare's API, from anywhere.
  Schema.Struct({
    driver: Schema.Literal('cloudflare-kv-http'),
    accountId: Schema.String,
    namespaceId: Schema.String,
    apiToken: Schema.String,
    base
  }),
  Schema.Struct({ driver: Schema.Literal('memory') })
]);

type Driver = typeof Driver.Type;

const Storage = Schema.Struct({
  keyValue: Schema.optionalKey(Driver),
  media: Schema.optionalKey(Driver),
  reads: Schema.optionalKey(Driver)
});

// A bad VENDA_STORAGE fails the app's start, with the reason.
const decodeStorage = Schema.decodeUnknownSync(Schema.fromJsonString(Storage));

function driverOf(spec: Driver) {
  switch (spec.driver) {
    case 'cloudflare-kv-binding':
      return kvBinding(spec);
    case 'cloudflare-r2-binding':
      return r2Binding(spec);
    case 'cloudflare-kv-http':
      return kvHttp(spec);
    case 'memory':
      return memory();
  }
}

const storageOf = (spec: Driver | undefined) =>
  spec && createStorage({ driver: driverOf(spec) });

/** The mounts, with those VENDA_STORAGE names in their place. */
export function withStorage<M extends Stores>(
  mounts: M,
  json: string | undefined
): M {
  if (json === undefined) return mounts;

  const storage = decodeStorage(json);

  return {
    ...mounts,
    keyValue: storageOf(storage.keyValue) ?? mounts.keyValue,
    media: storageOf(storage.media) ?? mounts.media,
    reads: storageOf(storage.reads) ?? mounts.reads
  };
}
