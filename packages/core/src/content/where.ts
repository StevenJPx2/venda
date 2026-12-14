// `?where=topics:design`: entries whose relation field holds a slug. When the
// field points to a nested taxonomy (one with a `parent` relation), the terms
// inside that one count too, found by walking parents in SQL.
import { CannotFilter } from '@venda/contract';
import { and, sql, type SQL } from 'drizzle-orm';
import { Effect, Option } from 'effect';
import { contentEntries } from './schema';
import { modelOf } from './tables';

// Field keys are letters, digits and underscores, and slugs are checked
// below, so neither needs quoting beyond binding.
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

interface Condition {
  readonly key: string;
  readonly slug: string;
  readonly to: string;
  readonly nested: boolean;
}

/** The slug and every term inside it, in `taxonomy`. */
const termAndInside = (taxonomy: string, slug: string) =>
  sql`WITH RECURSIVE terms(slug) AS (SELECT ${slug} UNION SELECT inner_term.slug FROM content_entries AS inner_term JOIN terms ON json_extract(inner_term.data_json, '$.parent') = terms.slug WHERE inner_term.collection = ${taxonomy}) SELECT slug FROM terms`;

const holds = ({ key, slug, to, nested }: Condition): SQL =>
  nested
    ? sql`EXISTS (SELECT 1 FROM json_each(${contentEntries.dataJson}, ${`$.${key}`}) WHERE value IN (${termAndInside(to, slug)}))`
    : sql`EXISTS (SELECT 1 FROM json_each(${contentEntries.dataJson}, ${`$.${key}`}) WHERE value = ${slug})`;

/** Whether `collection` nests its terms: a taxonomy with a parent relation. */
const nests = (collection: string) =>
  Effect.map(modelOf(collection), found =>
    Option.match(found, {
      onNone: () => false,
      onSome: model =>
        model.kind === 'taxonomy' && model.fields.parent?.type === 'relation'
    })
  );

/** The condition `where` asks for on `collection`'s entries; undefined for none. */
export const whereCondition = Effect.fnUntraced(function* (
  collection: string,
  where: string | undefined
) {
  const pairs = (where ?? '').split(',').flatMap(pair => pair.trim() || []);

  if (pairs.length === 0) return undefined;

  const model = Option.getOrUndefined(yield* modelOf(collection));
  const conditions = yield* Effect.forEach(pairs, pair =>
    Effect.gen(function* () {
      const [key = '', slug = ''] = pair.split(':');
      const field =
        model && Object.hasOwn(model.fields, key)
          ? model.fields[key]
          : undefined;

      if (field?.type !== 'relation' || !SLUG.test(slug))
        return yield* new CannotFilter({ collection, where: pair });

      return holds({ key, slug, to: field.to, nested: yield* nests(field.to) });
    })
  );

  return and(...conditions);
});
