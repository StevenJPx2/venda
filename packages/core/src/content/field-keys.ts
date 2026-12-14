// The keys of a model's fields of one type, for the collections a read holds.
import type { Field } from '@venda/content';
import { Effect, Option } from 'effect';
import { modelOf } from './tables';

/** Each collection's keys of fields of `type`. */
export const fieldKeys = Effect.fnUntraced(function* (
  collections: Iterable<string>,
  type: Field['type']
) {
  const keys = new Map<string, ReadonlyArray<string>>();

  for (const collection of new Set(collections)) {
    const model = Option.getOrUndefined(yield* modelOf(collection));

    keys.set(
      collection,
      Object.entries(model?.fields ?? {}).flatMap(([key, field]) =>
        field.type === type ? [key] : []
      )
    );
  }

  return keys;
});
