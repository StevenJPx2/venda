// Menu fields as sites read them: each item gains `href`, the page of the
// entry it links to (in the language asked for) or its address. An item for
// an entry that is not published, or has no page, is left out with its
// children (docs/plans/step-7-site-structure.md).
import { menuEntryOf, type Json, type MenuItem } from '@venda/content';
import { Effect, Option, Schema } from 'effect';
import { modelOf } from './tables';

/** The pages of published entries of `collection` by slug, in the read's language. */
type PageFinder<X, R> = (
  collection: string,
  slugs: ReadonlyArray<string>
) => Effect.Effect<ReadonlyMap<string, string | null>, X, R>;

interface Placed {
  readonly collection: string;
  readonly data: { readonly [key: string]: Json };
}

const decodeMenu = Schema.decodeUnknownOption(
  Schema.Array(
    Schema.Struct({
      label: Schema.String,
      to: Schema.String,
      children: Schema.optionalKey(Schema.Array(Schema.Json))
    })
  )
);

const itemsOf = (value: Json | undefined): ReadonlyArray<MenuItem> =>
  Option.getOrElse(decodeMenu(value), () => []).map(item => ({
    label: item.label,
    to: item.to,
    children: itemsOf(item.children)
  }));

const flat = (items: ReadonlyArray<MenuItem>): ReadonlyArray<MenuItem> =>
  items.flatMap(item => [item, ...flat(item.children ?? [])]);

/** Each collection's menu field keys, for the collections the entries are in. */
const menuKeys = Effect.fnUntraced(function* (collections: Iterable<string>) {
  const keys = new Map<string, ReadonlyArray<string>>();

  for (const collection of new Set(collections)) {
    const model = Option.getOrUndefined(yield* modelOf(collection));

    keys.set(
      collection,
      Object.entries(model?.fields ?? {}).flatMap(([key, field]) =>
        field.type === 'menu' ? [key] : []
      )
    );
  }

  return keys;
});

type Hrefs = ReadonlyMap<string, string | null>;

function linked(items: ReadonlyArray<MenuItem>, hrefs: Hrefs): Json {
  return items.flatMap(item => {
    const entry = menuEntryOf(item.to);
    const href = entry ? hrefs.get(item.to) : item.to;

    if (!href) return [];

    const children = linked(item.children ?? [], hrefs);

    return [
      Array.isArray(children) && children.length > 0
        ? { label: item.label, to: item.to, href, children }
        : { label: item.label, to: item.to, href }
    ];
  });
}

/** The pages each linked entry has, by `<collection>/<slug>`. */
const pagesFor = Effect.fnUntraced(function* <X, R>(
  items: ReadonlyArray<MenuItem>,
  find: PageFinder<X, R>
) {
  const wanted = new Map<string, string[]>();

  for (const item of flat(items)) {
    const entry = menuEntryOf(item.to);

    if (entry)
      wanted.set(entry.collection, [
        ...(wanted.get(entry.collection) ?? []),
        entry.slug
      ]);
  }

  const hrefs = new Map<string, string | null>();

  for (const [collection, slugs] of wanted)
    for (const [slug, path] of yield* find(collection, slugs))
      hrefs.set(`${collection}/${slug}`, path);

  return hrefs;
});

/** The entries with each menu field's items linked. */
export const withMenus = Effect.fnUntraced(function* <E extends Placed, X, R>(
  entries: ReadonlyArray<E>,
  find: PageFinder<X, R>
) {
  const keys = yield* menuKeys(entries.map(entry => entry.collection));
  const menus = entries.flatMap(entry =>
    (keys.get(entry.collection) ?? []).flatMap(key => itemsOf(entry.data[key]))
  );

  if (menus.length === 0) return entries;

  const hrefs = yield* pagesFor(menus, find);

  return entries.map(entry => ({
    ...entry,
    data: {
      ...entry.data,
      ...Object.fromEntries(
        (keys.get(entry.collection) ?? []).map(key => [
          key,
          linked(itemsOf(entry.data[key]), hrefs)
        ])
      )
    }
  }));
});
