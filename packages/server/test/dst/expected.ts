// What the index should hold, worked out again from the files alone, with
// the same readers the app uses. Each file is read once per SHA.
import {
  readCollectionConfig,
  readEntry,
  type CollectionModel,
  type Entry
} from '@venda/content';
import { DateTime, Effect, Option, Predicate, Result, Schema } from 'effect';

/** JSON with its keys sorted, so equal data compares equal however it was built. */
export const canonical = (value: Schema.Json | Entry['data']): string =>
  JSON.stringify(value, (_key, each: Schema.Json) =>
    Predicate.isObject(each) && !Array.isArray(each)
      ? Object.fromEntries(
          Object.entries(each).sort(([a], [b]) => a.localeCompare(b))
        )
      : each
  );

/** `publishedAt` in UTC, as the index stores it. */
export const utc = (value: string | undefined) =>
  Option.getOrNull(
    Option.map(
      Option.flatMap(Option.fromNullishOr(value), DateTime.make),
      DateTime.formatIso
    )
  );

/** A collection's model, and the SHA of the `config.ts` it came from. */
export interface Model {
  readonly sha: string;
  readonly model: CollectionModel;
}

export class Expected {
  readonly #models = new Map<string, CollectionModel | null>();
  readonly #entries = new Map<string, Entry | null>();

  /** The model a `config.ts` at this SHA declares, or null when it is invalid. */
  model(path: string, sha: string, text: string): CollectionModel | null {
    const known = this.#models.get(sha);

    if (known !== undefined) return known;

    const read = Result.getOrNull(
      Effect.runSync(Effect.result(readCollectionConfig(path, text)))
    );

    this.#models.set(sha, read);

    return read;
  }

  /** The entry a file at this SHA holds under `model`, or null when it does not fit. */
  entry(model: Model, path: string, sha: string, text: string): Entry | null {
    const key = `${model.sha}:${path}:${sha}`;
    const known = this.#entries.get(key);

    if (known !== undefined) return known;

    const read = Result.getOrNull(
      Effect.runSync(Effect.result(readEntry(model.model, path, text)))
    );

    this.#entries.set(key, read);

    return read;
  }
}
