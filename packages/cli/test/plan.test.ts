import { holds, oneOf } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { expect, it } from 'vitest';
import { pendingChanges, planPull, type Shas } from '../src/plan';

// A few paths and a few SHAs, so the three views often agree and often not.
const PATHS = ['a.md', 'b.md', 'c.md', 'd.md', 'site.ts'] as const;

const view: Arbitrary.Arbitrary<Shas> = Arbitrary.map(
  Arbitrary.array(Arbitrary.all([oneOf(PATHS), oneOf(['1', '2', '3'])]), {
    maxLength: PATHS.length
  }),
  entries => new Map(entries)
);

const views = Arbitrary.all({
  local: view,
  manifest: view,
  site: view,
  discard: Arbitrary.schema(Schema.Boolean)
});

/** The folder after a pull: fetched files follow the site, removed ones go. */
function pulled(
  local: Shas,
  site: Shas,
  fetch: ReadonlyArray<string>,
  remove: ReadonlyArray<string>
) {
  const folder = new Map(local);

  for (const path of fetch) folder.set(path, site.get(path) ?? '');

  for (const path of remove) folder.delete(path);

  return folder;
}

it('keeps every file changed here, and brings every other file to the site', () => {
  holds(views, ({ local, manifest, site, discard }) => {
    const plan = planPull(local, manifest, site, discard);
    const folder = pulled(local, site, plan.fetch, plan.remove);

    for (const path of PATHS) {
      const changedHere = local.get(path) !== manifest.get(path);
      // A new file the site has never had is the folder's alone.
      const unknownToSite = !site.has(path) && !manifest.has(path);

      expect(folder.get(path)).toBe(
        (changedHere && !discard) || unknownToSite
          ? local.get(path)
          : site.get(path)
      );
    }
  });
});

it('reports a conflict exactly where both sides changed differently', () => {
  holds(views, ({ local, manifest, site, discard }) => {
    const plan = planPull(local, manifest, site, discard);
    const expected = PATHS.filter(
      path =>
        !discard &&
        local.get(path) !== manifest.get(path) &&
        site.get(path) !== manifest.get(path) &&
        local.get(path) !== site.get(path)
    );

    expect(plan.conflicts).toEqual(expected);
  });
});

it("records the site's SHA for every file that now matches it, and the old one for files kept", () => {
  holds(views, ({ local, manifest, site, discard }) => {
    const plan = planPull(local, manifest, site, discard);
    const folder = pulled(local, site, plan.fetch, plan.remove);

    for (const path of PATHS)
      expect(plan.manifest.get(path)).toBe(
        folder.get(path) === site.get(path)
          ? site.get(path)
          : manifest.get(path)
      );
  });
});

it('fetches and removes each file at most once, A to Z', () => {
  holds(views, ({ local, manifest, site, discard }) => {
    const { fetch, remove } = planPull(local, manifest, site, discard);
    const touched = [...fetch, ...remove];

    expect(new Set(touched).size).toBe(touched.length);
    expect(fetch).toEqual(fetch.toSorted());
    expect(remove).toEqual(remove.toSorted());
  });
});

it('lists what changed since the pull, from the SHA each was pulled at', () => {
  holds(views, ({ local, manifest }) => {
    const pending = pendingChanges(local, manifest);

    expect(pending.map(each => each.path)).toEqual(
      PATHS.filter(path => local.get(path) !== manifest.get(path)).toSorted()
    );

    for (const { path, kind, baseSha } of pending) {
      expect(baseSha).toBe(manifest.get(path) ?? null);
      expect(kind).toBe(
        !manifest.has(path) ? 'new' : local.has(path) ? 'changed' : 'deleted'
      );
    }
  });
});

it('leaves nothing to push after a pull that discards changes', () => {
  holds(views, ({ local, manifest, site }) => {
    const plan = planPull(local, manifest, site, true);
    const folder = pulled(local, site, plan.fetch, plan.remove);

    expect(
      pendingChanges(folder, plan.manifest).filter(each => each.kind !== 'new')
    ).toEqual([]);
  });
});
