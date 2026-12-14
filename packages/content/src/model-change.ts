// Moving an entry's values from one model to the next: a renamed field takes
// its old value, a removed one drops it, and a retyped one keeps it only when
// it fits the new type (a date gains midnight UTC to become a date and time).
import { isEmptyDoc, isRichTextDoc } from '@venda/richtext';
import { Predicate, Result, Schema } from 'effect';
import type { FieldValue } from './entry';
import { fieldSchema } from './fields';
import type { CollectionModel, Field } from './model';

/** Each new field's key and the old field it takes its value from. */
export type FieldSources = ReadonlyMap<string, string>;

/** Which old field each new field reads, given renames (old key → new key). */
export function fieldSources(
  old: CollectionModel,
  next: CollectionModel,
  renames: Readonly<Record<string, string>>
): Result.Result<FieldSources, string> {
  const sources = new Map<string, string>();

  for (const [from, to] of Object.entries(renames)) {
    if (!Object.hasOwn(old.fields, from))
      return Result.fail(`There is no field "${from}" to rename`);
    if (!Object.hasOwn(next.fields, to) || Object.hasOwn(next.fields, from))
      return Result.fail(
        `"${from}" is renamed to "${to}", so the model must have "${to}" and not "${from}"`
      );
    if (
      sources.has(to) ||
      (Object.hasOwn(old.fields, to) && !Object.hasOwn(renames, to))
    )
      return Result.fail(`"${to}" already has its own values`);

    sources.set(to, from);
  }

  for (const key of Object.keys(next.fields))
    if (!sources.has(key) && Object.hasOwn(old.fields, key))
      sources.set(key, key);

  return Result.succeed(sources);
}

const present = (value: FieldValue | undefined): value is FieldValue =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(isRichTextDoc(value) && isEmptyDoc(value));

/** A value as its new type keeps it: a date gets midnight, one entry becomes a list of one. */
function convertedValue(from: Field, to: Field, value: FieldValue) {
  if (!Predicate.isString(value)) return value;

  if (from.type === 'date' && to.type === 'datetime')
    return `${value}T00:00:00Z`;

  return to.type === 'relation' && to.many ? [value] : value;
}

/** One value in its new field, or why it does not fit. */
function moved(
  key: string,
  from: Field,
  to: Field,
  value: FieldValue
): Result.Result<FieldValue, string> {
  if ((from.type === 'richtext') !== (to.type === 'richtext'))
    return Result.fail(
      `${key} cannot change to or from rich text while it has a value`
    );

  const schema = fieldSchema(to);

  if (schema === undefined) return Result.succeed(value);

  const converted = convertedValue(from, to, value);

  return Result.mapBoth(Schema.decodeUnknownResult(schema)(converted), {
    onFailure: error => `${key}: ${error.message}`,
    onSuccess: () => converted
  });
}

/** An entry's values under the next model, or why one of them does not fit. */
export function moveData(
  old: CollectionModel,
  next: CollectionModel,
  sources: FieldSources,
  data: Readonly<Record<string, FieldValue>>
): Result.Result<Record<string, FieldValue>, string> {
  return Result.gen(function* () {
    const out: Record<string, FieldValue> = {};

    for (const [key, field] of Object.entries(next.fields)) {
      const source = sources.get(key);
      const from = source === undefined ? undefined : old.fields[source];
      const value = source === undefined ? undefined : data[source];

      if (from !== undefined && present(value))
        out[key] = yield* moved(key, from, field, value);
    }

    return out;
  });
}
