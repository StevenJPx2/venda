// The parts of `pnpm mutate` that decide, without running anything: which
// shard mutates which file, and a package's score from its mutants.

const DETECTED = new Set(['Killed', 'Timeout']);
const COUNTED = new Set([...DETECTED, 'Survived', 'NoCoverage']);

/** Mutants a test caught (killed or timed out), and mutants a test could have caught. */
export function countsOf(statuses) {
  const counted = statuses.filter(status => COUNTED.has(status));

  return {
    detected: counted.filter(status => DETECTED.has(status)).length,
    counted: counted.length
  };
}

/** Caught over catchable, as a percentage; a package with nothing to catch scores 100. */
export const scoreOf = ({ detected, counted }) =>
  counted === 0 ? 100 : (100 * detected) / counted;

/** Reads "2/4" as shard 2 of 4. */
export function parseShard(text) {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(text);
  const index = Number(match?.[1]);
  const total = Number(match?.[2]);

  if (!match || index > total)
    throw new Error(
      `--shard takes "<index>/<total>", such as 2/4, not "${text}"`
    );

  return { index, total };
}

/**
 * Splits files into `total` shards of about equal cost, the costliest file
 * first onto the shard with least so far. Each file is in exactly one shard,
 * and the same files and costs always split the same way.
 */
export function planShards(files, total) {
  const shards = Array.from({ length: total }, () => ({ cost: 0, files: [] }));
  const byCost = [...files].sort(
    (a, b) => b.cost - a.cost || a.id.localeCompare(b.id)
  );

  for (const file of byCost) {
    const lightest = shards.reduce((best, shard) =>
      shard.cost < best.cost ? shard : best
    );

    lightest.cost += file.cost;
    lightest.files.push(file.id);
  }

  return shards;
}

/**
 * Sums each package's counts over every shard's results. Throws unless the
 * results are exactly shards 1 to n of one split.
 */
export function mergeShards(results) {
  const total = results[0]?.shard.total ?? 0;
  const seen = new Set(results.map(({ shard }) => shard.index));

  if (
    total === 0 ||
    results.some(({ shard }) => shard.total !== total) ||
    seen.size !== total ||
    results.length !== total
  )
    throw new Error('--merge needs the results of every shard of one split');

  const merged = {};

  for (const { counts } of results)
    for (const [name, { detected, counted }] of Object.entries(counts)) {
      const sum = merged[name] ?? { detected: 0, counted: 0 };

      merged[name] = {
        detected: sum.detected + detected,
        counted: sum.counted + counted
      };
    }

  return merged;
}
