// Settings → Collections: an administrator reads, changes, creates and
// deletes collections' models. A change writes the new config.ts, every entry
// file holding a changed field and every working record it moves in one
// batch (files.ts), refused whole if anything in the collection moved.
import type { Named } from '@gdp-ts/core';
import {
  CollectionNotEmpty,
  CollectionNotFound,
  Conflict,
  EntriesDoNotFit,
  InvalidContent,
  ModelChange,
  type EntryTrashed,
  ModelChangeTooLarge,
  ModelDocument,
  type UserId
} from '@venda/contract';
import {
  checkModel,
  fieldSources,
  hasComments,
  printCollectionConfig,
  readCollectionDefinition,
  STANDARD_BLOCKS,
  type Json,
  type ModelInput
} from '@venda/content';
import { and, count, eq, like, ne } from 'drizzle-orm';
import { Effect, Option, Result } from 'effect';
import type { IsAdministrator } from '../auth/proofs/is-administrator';
import { Database } from '../database';
import { authorOf } from './author';
import { fileAt, guard, writeFiles, writeModelFree } from './files';
import { followModels } from './model-follow';
import { planModelChange, type ModelPlan } from './model-plan';
import { contentFiles, contentWork } from './schema';
import { dataFrom } from './work-read';

export interface ModelSave {
  readonly model: Readonly<Record<string, Json>>;
  readonly baseSha: string;
  readonly renames: Readonly<Record<string, string>>;
  readonly preview: boolean;
}

export interface NewCollection {
  readonly folder: string;
  readonly name: string;
  readonly kind: ModelInput['kind'];
}

const FOLDER = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** D1 runs at most 1,000 queries for one request; a change stays well under. */
const QUERY_BUDGET = 900;

const configPath = (collection: string) => `${collection}/config.ts`;

const invalid = (message: string) => new InvalidContent({ message });

/** A collection's `config.ts`, and its model as written and resolved. */
const configOf = (collection: string) =>
  Effect.gen(function* () {
    const path = configPath(collection);
    const file = Option.getOrNull(yield* fileAt(path));

    if (file === null) return yield* new CollectionNotFound({ collection });

    const definition = yield* readCollectionDefinition(path, file.text).pipe(
      Effect.mapError(error => invalid(error.message))
    );

    return { path, ...file, ...definition };
  });

/** Entry files, saved edits and entries in Trash. */
const countsOf = (collection: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const inCollection = eq(contentWork.collection, collection);
    const [entries] = yield* db
      .select({ n: count() })
      .from(contentFiles)
      .where(
        and(
          like(contentFiles.path, `${collection}/%`),
          ne(contentFiles.path, configPath(collection))
        )
      );
    const [saved] = yield* db
      .select({ n: count() })
      .from(contentWork)
      .where(
        and(
          inCollection,
          eq(contentWork.status, 'active'),
          eq(contentWork.dirty, true)
        )
      );
    const [trashed] = yield* db
      .select({ n: count() })
      .from(contentWork)
      .where(and(inCollection, eq(contentWork.status, 'trashed')));

    return {
      entries: entries?.n ?? 0,
      saved: saved?.n ?? 0,
      trashed: trashed?.n ?? 0
    };
  });

export const getModel = <A>(collection: string, _admin: IsAdministrator<A>) =>
  Effect.gen(function* () {
    const config = yield* configOf(collection);

    return new ModelDocument({
      model: dataFrom(JSON.stringify(config.input)),
      sha: config.sha,
      hasComments: hasComments(config.text),
      ...(yield* countsOf(collection))
    });
  });

/** The batch holds only while the collection's entry files are as read. */
const filesUnmoved = (collection: string, plan: ModelPlan) =>
  guard(
    `(SELECT IFNULL(group_concat(part, ','), '') FROM (SELECT path || ':' || sha AS part
      FROM content_files WHERE path LIKE ? AND path <> ? ORDER BY path)) IS ?`,
    [`${collection}/%`, configPath(collection), plan.fingerprint]
  );

/** Fails unless one request can make the change: the index reads every entry again. */
const withinBudget = (plan: ModelPlan, records: number) => {
  const cost = plan.entries + 6 * plan.files.length + records;

  return cost <= QUERY_BUDGET
    ? Effect.void
    : Effect.fail(
        new ModelChangeTooLarge({
          entries: plan.files.length + records,
          limit: Math.max(0, Math.floor((QUERY_BUDGET - plan.entries) / 7))
        })
      );
};

/** The change's config, entry files to write again, and working records it moves. */
const changeOf = (collection: string, input: ModelSave) =>
  Effect.gen(function* () {
    const config = yield* configOf(collection);

    if (config.sha !== input.baseSha)
      return yield* new Conflict({ path: config.path, sha: config.sha });

    const checked = checkModel(input.model);

    if (Result.isFailure(checked)) return yield* invalid(checked.failure);

    const sources = fieldSources(
      config.model,
      checked.success.model,
      input.renames
    );

    if (Result.isFailure(sources)) return yield* invalid(sources.failure);

    const plan = yield* planModelChange({
      collection,
      old: config.model,
      next: checked.success.model,
      sources: sources.success
    });
    const text = printCollectionConfig(checked.success.input);
    const changes = [
      { path: config.path, text, baseSha: config.sha },
      ...plan.files
    ];
    const follow = yield* followModels(changes, input.renames);

    return { config, plan, text, changes, follow };
  });

const trashedNow = (error: EntryTrashed) =>
  new Conflict({ path: `${error.collection}/${error.slug}.md`, sha: null });

export const saveModel = <A>(
  user: Named<A, UserId>,
  collection: string,
  input: ModelSave,
  _admin: IsAdministrator<A>
) =>
  Effect.gen(function* () {
    const change = yield* changeOf(collection, input);
    const { config, plan, follow } = change;
    const files = new Set(plan.refused.map(entry => entry.path));
    const refused = [
      ...plan.refused,
      ...follow.refused.filter(entry => !files.has(entry.path))
    ];
    const summary = {
      entries: plan.files.map(file => file.path),
      saved: follow.saved,
      trashed: follow.trashed,
      refused
    };

    if (input.preview) return new ModelChange({ sha: null, ...summary });
    if (refused.length) return yield* new EntriesDoNotFit({ entries: refused });
    if (change.text === config.text)
      return new ModelChange({ sha: config.sha, ...summary });

    yield* withinBudget(plan, follow.writes.length);

    const written = yield* writeFiles(change.changes, {
      author: yield* authorOf(user.value),
      message: `Change the ${collection} model`,
      mode: 'strict',
      renames: input.renames,
      guards: [filesUnmoved(collection, plan)]
    }).pipe(
      Effect.catchTag('GuardRefused', () =>
        Effect.flatMap(fileAt(config.path), file =>
          Effect.fail(
            new Conflict({
              path: config.path,
              sha: Option.getOrNull(file)?.sha ?? null
            })
          )
        )
      ),
      // An entry trashed since it was read moved too.
      Effect.catchTag('EntryTrashed', error => Effect.fail(trashedNow(error)))
    );

    return new ModelChange({ sha: written[0]?.sha ?? null, ...summary });
  });

// What each kind needs from the start: posts and pages a title and a body, a
// taxonomy its terms' names.
const STARTING_FIELDS: Record<NewCollection['kind'], Json> = {
  posts: {
    title: { type: 'text', required: true },
    body: { type: 'richtext' }
  },
  pages: {
    title: { type: 'text', required: true },
    body: { type: 'richtext' }
  },
  single: {},
  records: {},
  taxonomy: { title: { type: 'text', required: true, label: 'Name' } },
  sections: {
    title: { type: 'text', required: true },
    blocks: {
      type: 'blocks',
      blocks: {
        text: STANDARD_BLOCKS.text,
        cta: STANDARD_BLOCKS.cta
      }
    }
  }
};

const startingModel = (input: NewCollection): Json => ({
  name: input.name.trim(),
  kind: input.kind,
  fields: STARTING_FIELDS[input.kind]
});

export const createModel = <A>(
  user: Named<A, UserId>,
  input: NewCollection,
  _admin: IsAdministrator<A>
) =>
  Effect.gen(function* () {
    if (!FOLDER.test(input.folder))
      return yield* invalid(
        'A folder name uses lowercase letters and digits, with hyphens between words'
      );

    const checked = checkModel(startingModel(input));

    if (Result.isFailure(checked)) return yield* invalid(checked.failure);

    const [written] = yield* writeModelFree(
      [
        {
          path: configPath(input.folder),
          text: printCollectionConfig(checked.success.input),
          baseSha: null
        }
      ],
      {
        author: yield* authorOf(user.value),
        message: `Add the ${input.folder} collection`,
        mode: 'strict'
      }
    ).pipe(Effect.catchTag('EntryTrashed', Effect.die));

    return new ModelDocument({
      model: dataFrom(JSON.stringify(checked.success.input)),
      sha: written?.sha ?? '',
      hasComments: false,
      entries: 0,
      saved: 0,
      trashed: 0
    });
  });

/** No entry file, saved new entry or entry in Trash is left in the collection. */
const emptyGuard = (collection: string) =>
  guard(
    `NOT EXISTS (SELECT 1 FROM content_files WHERE path LIKE ? AND path <> ?)
      AND NOT EXISTS (SELECT 1 FROM content_work WHERE collection = ?
        AND (status = 'trashed' OR dirty = 1))`,
    [`${collection}/%`, configPath(collection), collection]
  );

export const deleteModel = <A>(
  user: Named<A, UserId>,
  collection: string,
  baseSha: string,
  _admin: IsAdministrator<A>
) =>
  Effect.gen(function* () {
    const config = yield* configOf(collection);

    if (config.sha !== baseSha)
      return yield* new Conflict({ path: config.path, sha: config.sha });

    const counts = yield* countsOf(collection);

    if (counts.entries + counts.saved + counts.trashed > 0)
      return yield* new CollectionNotEmpty({ collection });

    yield* writeModelFree([{ path: config.path, text: null, baseSha }], {
      author: yield* authorOf(user.value),
      message: `Delete the ${collection} collection`,
      mode: 'strict',
      guards: [emptyGuard(collection)]
    }).pipe(
      Effect.catchTag('GuardRefused', () =>
        Effect.fail(new CollectionNotEmpty({ collection }))
      ),
      Effect.catchTag('EntryTrashed', Effect.die)
    );

    return null;
  });
