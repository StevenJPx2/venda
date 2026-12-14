// A menu field's items as the menu editor keeps them: each with an id, so
// rows keep their place while they are typed in, and blank ones left out of
// the value it saves.
import type { FieldValue } from '@venda/admin';
import { Option, Schema } from 'effect';

export interface MenuRow {
  readonly id: number;
  readonly label: string;
  readonly to: string;
  readonly children: ReadonlyArray<MenuRow>;
}

/** Items deep, as the content model allows. */
export const MENU_DEPTH = 3;

const Item = Schema.Struct({
  label: Schema.String,
  to: Schema.String,
  children: Schema.optionalKey(Schema.Array(Schema.Json))
});

const decodeItems = Schema.decodeUnknownOption(Schema.Array(Item));

let nextId = 0;

export function menuRow(label = '', to = ''): MenuRow {
  nextId += 1;

  return { id: nextId, label, to, children: [] };
}

/** The rows a stored menu shows. */
export const rowsOf = (value: FieldValue | null): ReadonlyArray<MenuRow> =>
  Option.getOrElse(decodeItems(value), () => []).map(item => ({
    ...menuRow(item.label, item.to),
    children: rowsOf(item.children ?? null)
  }));

/** The menu as stored: rows with a label and a link, each with its own. */
export const menuValue = (rows: ReadonlyArray<MenuRow>): FieldValue[] =>
  rows.flatMap(row => {
    const label = row.label.trim();
    const to = row.to.trim();
    const children = menuValue(row.children);

    if (!label || !to) return [];

    return [children.length ? { label, to, children } : { label, to }];
  });
