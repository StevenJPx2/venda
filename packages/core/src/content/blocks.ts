// Blocks fields as sites read them: a `section` block is replaced by the
// blocks of the section it names (published, in the read's language; left out
// when there is none), and an `entries` widget gets `items`, its
// collection's latest published entries (docs/plans/step-7-site-structure.md).
import { sectionOf, WIDGET_MAX, type Json } from '@venda/content';
import { Effect, Option, Predicate, Schema } from 'effect';
import { fieldKeys } from './field-keys';
import { modelOf } from './tables';

type Data = { readonly [key: string]: Json };

interface Placed {
  readonly collection: string;
  readonly data: Data;
}

interface BlockReaders<X, R> {
  /** Published entries' data by slug, in the read's language. */
  readonly sections: (
    collection: string,
    slugs: ReadonlyArray<string>
  ) => Effect.Effect<ReadonlyMap<string, Data>, X, R>;
  /** A collection's latest published entries, as JSON; none when the read is itself a widget's. */
  readonly latest:
    | ((
        collection: string,
        where: string | undefined
      ) => Effect.Effect<ReadonlyArray<Json>, never, R>)
    | undefined;
}

// A widget shows this many entries unless it says.
const WIDGET_COUNT = 5;

// Widgets filled in one read: each is a query of its own.
const WIDGETS_PER_READ = 10;

const decodeBlocks = Schema.decodeUnknownOption(
  Schema.Array(Schema.Record(Schema.String, Schema.Json))
);

const blocksOf = (value: Json | undefined): ReadonlyArray<Data> =>
  Option.getOrElse(decodeBlocks(value), () => []);

const textIn = (block: Data, key: string) => {
  const value = block[key];

  return Predicate.isString(value) ? value : undefined;
};

/** The sections the blocks name, each by `<collection>/<slug>`, as their blocks. */
const sectionsFor = Effect.fnUntraced(function* <X, R>(
  blocks: ReadonlyArray<Data>,
  read: BlockReaders<X, R>['sections']
) {
  const wanted = new Map<string, string[]>();

  for (const name of blocks.flatMap(block => textIn(block, 'section') ?? [])) {
    const section = sectionOf(name);

    if (section)
      wanted.set(section.collection, [
        ...(wanted.get(section.collection) ?? []),
        section.slug
      ]);
  }

  const found = new Map<string, ReadonlyArray<Data>>();

  for (const [collection, slugs] of wanted) {
    const model = Option.getOrUndefined(yield* modelOf(collection));

    if (model?.kind !== 'sections') continue;

    for (const [slug, data] of yield* read(collection, slugs))
      found.set(`${collection}/${slug}`, blocksOf(data.blocks));
  }

  return found;
});

const inline = (
  blocks: ReadonlyArray<Data>,
  sections: ReadonlyMap<string, ReadonlyArray<Data>>
) =>
  blocks.flatMap(block =>
    block.type === 'section'
      ? (sections.get(textIn(block, 'section') ?? '') ?? []).filter(
          each => each.type !== 'section'
        )
      : [block]
  );

const widgetKey = (block: Data) =>
  `${textIn(block, 'collection') ?? ''}?${textIn(block, 'where') ?? ''}`;

/** The latest entries for each distinct widget, the first few only. */
const widgetsFor = Effect.fnUntraced(function* <R>(
  blocks: ReadonlyArray<Data>,
  latest: BlockReaders<never, R>['latest']
) {
  const keys = [
    ...new Set(
      blocks.flatMap(block =>
        block.type === 'entries' ? [widgetKey(block)] : []
      )
    )
  ].slice(0, WIDGETS_PER_READ);
  const found = new Map<string, ReadonlyArray<Json>>();

  for (const key of latest ? keys : []) {
    const [collection = '', where = ''] = key.split('?');

    found.set(
      key,
      yield* latest?.(collection, where || undefined) ?? Effect.succeed([])
    );
  }

  return found;
});

function filled(
  block: Data,
  widgets: ReadonlyMap<string, ReadonlyArray<Json>>
) {
  if (block.type !== 'entries') return block;

  const count = Predicate.isNumber(block.count) ? block.count : WIDGET_COUNT;

  return {
    ...block,
    items: (widgets.get(widgetKey(block)) ?? []).slice(
      0,
      Math.min(count, WIDGET_MAX)
    )
  };
}

/** The entries with each blocks field's sections in place and widgets filled. */
export const withBlocks = Effect.fnUntraced(function* <E extends Placed, X, R>(
  entries: ReadonlyArray<E>,
  read: BlockReaders<X, R>
) {
  const keys = yield* fieldKeys(
    entries.map(entry => entry.collection),
    'blocks'
  );
  const listsOf = (entry: E) =>
    (keys.get(entry.collection) ?? []).map(
      key => [key, blocksOf(entry.data[key])] as const
    );
  const all = entries.flatMap(entry =>
    listsOf(entry).flatMap(([, blocks]) => blocks)
  );

  if (all.length === 0) return entries;

  const sections = yield* sectionsFor(all, read.sections);
  const widgets = yield* widgetsFor(inline(all, sections), read.latest);

  return entries.map(entry => ({
    ...entry,
    data: {
      ...entry.data,
      ...Object.fromEntries(
        listsOf(entry).map(([key, blocks]) => [
          key,
          inline(blocks, sections).map(block => filled(block, widgets))
        ])
      )
    }
  }));
});
