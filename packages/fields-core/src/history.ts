// Comparing a version of an entry with its copy: the fields that differ,
// each as short text for a side-by-side look.
import type { FieldValue } from '@venda/admin';
import type { CollectionField, EntryVersion } from '@venda/contract';
import { isRichTextDoc, toPlainText } from '@venda/richtext';
import { Predicate } from 'effect';

// Long values are cut for the side-by-side look.
const SHOWN = 240;

export interface FieldChange {
  readonly key: string;
  readonly label: string;
  readonly was: string;
  readonly is: string;
}

const cut = (text: string) =>
  text.length > SHOWN ? `${text.slice(0, SHOWN - 1)}…` : text;

const listText = (value: FieldValue) =>
  Array.isArray(value) && value.every(Predicate.isString)
    ? value.join(', ')
    : JSON.stringify(value);

const plainText = (value: FieldValue) => {
  if (Predicate.isString(value)) return value;

  return isRichTextDoc(value) ? toPlainText(value).trim() : listText(value);
};

/** A value as short text: words for rich text, lists joined, the rest as JSON. */
const valueText = (value: FieldValue | undefined) =>
  Predicate.isNullish(value) ? '' : cut(plainText(value));

const same = (a: FieldValue | undefined, b: FieldValue | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The model's fields whose values differ, in model order. */
export const fieldChanges = (
  fields: ReadonlyArray<CollectionField>,
  then: EntryVersion['data'],
  now: Readonly<Record<string, FieldValue>>
): ReadonlyArray<FieldChange> =>
  fields.flatMap(field =>
    same(then[field.key], now[field.key])
      ? []
      : [
          {
            key: field.key,
            label: field.label ?? field.key,
            was: valueText(then[field.key]),
            is: valueText(now[field.key])
          }
        ]
  );
