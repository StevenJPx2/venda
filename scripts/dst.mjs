// Runs the simulation tests (packages/server/test/dst).
//   pnpm dst                  seeds 1 to 500, and every seed that failed before
//   pnpm dst --seeds 20000    more seeds
//   pnpm dst --from 81000     start at another seed
//   pnpm dst --seed 81234     one seed, printing its whole trace
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    seed: { type: 'string' },
    seeds: { type: 'string' },
    from: { type: 'string' }
  }
});
const env = { ...process.env };

if (values.seed !== undefined) env.DST_SEED = values.seed;
if (values.seeds !== undefined) env.DST_SEEDS = values.seeds;
if (values.from !== undefined) env.DST_FROM = values.from;

const files = values.seed === undefined ? [] : ['test/dst/shard-0.sim.ts'];
const { status } = spawnSync(
  'pnpm',
  [
    '--filter',
    '@venda/server',
    'exec',
    'vitest',
    'run',
    '--config',
    'vitest.dst.config.ts',
    ...files
  ],
  { env, stdio: 'inherit' }
);

process.exit(status ?? 1);
