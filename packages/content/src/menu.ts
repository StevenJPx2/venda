// A menu field's value: a tree of links. Each item's `to` is an entry,
// `<collection>/<slug>`, or an address (one with a scheme, or a path, or an
// anchor). Public reads give each item an `href` (docs/plans/step-7-site-structure.md).
import { Schema } from 'effect';

// A type, not an interface, so it is JSON as entry data is.
export type MenuItem = {
  readonly label: string;
  readonly to: string;
  readonly children?: ReadonlyArray<MenuItem>;
};

/** Items deep: an item, its children, and theirs. */
const MENU_DEPTH = 3;

/** Items in one menu, counting children. */
const MENU_ITEMS = 200;

const MenuItemSchema: Schema.Codec<MenuItem> = Schema.Struct({
  label: Schema.NonEmptyString.check(Schema.isMaxLength(100)),
  to: Schema.NonEmptyString.check(Schema.isMaxLength(500)),
  children: Schema.optionalKey(
    Schema.Array(Schema.suspend((): Schema.Codec<MenuItem> => MenuItemSchema))
  )
});

const depthOf = (items: ReadonlyArray<MenuItem>): number =>
  Math.max(0, ...items.map(item => 1 + depthOf(item.children ?? [])));

const countOf = (items: ReadonlyArray<MenuItem>): number =>
  items.reduce((sum, item) => sum + 1 + countOf(item.children ?? []), 0);

export const MenuSchema = Schema.Array(MenuItemSchema).check(
  Schema.makeFilter(items => depthOf(items) <= MENU_DEPTH, {
    expected: `menu items at most ${MENU_DEPTH} deep`
  }),
  Schema.makeFilter(items => countOf(items) <= MENU_ITEMS, {
    expected: `at most ${MENU_ITEMS} menu items`
  })
);

const ENTRY = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** The entry an item links to; undefined for an address. */
export function menuEntryOf(to: string) {
  const [, collection, slug] = ENTRY.exec(to) ?? [];

  return collection && slug ? { collection, slug } : undefined;
}
