// Runs seeds as tests. `pnpm dst` sets how many and which:
//   DST_SEEDS=500       seeds 1 to 500, spread over the shard files
//   DST_FROM=81000      start there instead of 1
//   DST_SEED=81234      that one seed, printing its whole trace
import { expect, it } from 'vitest';
import { Checks } from './checks';
import { Scenario } from './scenario';
import { FAILED_BEFORE } from './seeds';
import { World } from './world';

const SHARDS = 4;

export async function simulate(seed: number) {
  const world = new World(seed);
  const checks = new Checks(world.db);

  world.sim.onStep = () => {
    for (const problem of checks.run()) world.sim.fail(problem);
  };

  new Scenario(world, checks).start();

  try {
    await world.sim.run();
  } finally {
    await world.close();
  }

  return world.sim;
}

function seedsFor(shard: number): Array<number> {
  const env = process.env;

  if (env.DST_SEED !== undefined)
    return shard === 0 ? [Number(env.DST_SEED)] : [];

  const from = Number(env.DST_FROM ?? 1);
  const count = Number(env.DST_SEEDS ?? 500);
  const seeds = Array.from({ length: count }, (_, index) => from + index);

  if (env.DST_FROM === undefined) seeds.push(...FAILED_BEFORE);

  return seeds.filter((_, index) => index % SHARDS === shard);
}

/** Declares this shard's seeds as tests. */
export function shard(index: number): void {
  const seeds = seedsFor(index);

  if (seeds.length === 0) it.skip('no seeds in this shard', () => undefined);

  it.each(seeds)('seed %i', async seed => {
    const sim = await simulate(seed);
    const report = [
      `Replay: pnpm dst --seed ${seed}`,
      ...sim.failures,
      '',
      ...sim.trace.slice(-60)
    ].join('\n');

    if (process.env.DST_SEED !== undefined)
      process.stderr.write(`${sim.trace.join('\n')}\n`);

    expect(sim.failures, report).toEqual([]);
  });
}
