// What every field input shares: its props, and turning an entry's stored
// value into what an input shows and back. An emptied input unsets its field,
// so an optional value left blank stays out of the file.
import type { FieldValue } from '@venda/admin';
import type { CollectionField } from '@venda/contract';
import { Option, Predicate, Schema } from 'effect';

export interface FieldProps {
  field: CollectionField;
  modelValue: FieldValue | null;
  readonly: boolean;
}

export const textOf = (value: FieldValue | null) =>
  Predicate.isString(value) ? value : '';

export const textValue = (text: string): string | null =>
  text === '' ? null : text;

export const tagsOf = (value: FieldValue | null): string[] =>
  Array.isArray(value) ? value.filter(Predicate.isString) : [];

/** A list's items. */
export const itemsOf = (value: FieldValue | null): FieldValue[] =>
  Array.isArray(value) ? [...value] : [];

const isGroup = Schema.is(Schema.Record(Schema.String, Schema.Json));

/** A group's values by sub-field key. */
export const groupOf = (
  value: FieldValue | null
): Readonly<Record<string, FieldValue>> =>
  isGroup(value) && !Array.isArray(value) ? value : {};

/** Text as a slug while it is typed: lowercase, with hyphens for spaces and symbols. */
export const slugText = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '');

/** A typed number, or null when the input is empty or not a number. */
export function numberValue(text: string | number): number | null {
  const value = Predicate.isNumber(text) ? text : Number(text);

  return text === '' || !Number.isFinite(value) ? null : value;
}

/** JSON text for the input. */
export const jsonText = (value: FieldValue | null) =>
  value === null ? '' : JSON.stringify(value, null, 2);

const decodeJson = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Json)
);

/** The value JSON text holds: null when blank, undefined when it is not JSON. */
export const jsonValue = (text: string): FieldValue | null | undefined =>
  text.trim() === '' ? null : Option.getOrUndefined(decodeJson(text));

/** The rows with the one at `from` moved to `to`. */
export function moved<T>(rows: ReadonlyArray<T>, from: number, to: number) {
  const next = [...rows];
  const [row] = next.splice(from, 1);

  if (row !== undefined) next.splice(to, 0, row);

  return next;
}
