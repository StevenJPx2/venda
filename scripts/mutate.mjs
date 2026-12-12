// Mutation tests: Stryker changes the code a little at a time, and the
// package's unit tests must notice each change.
//   pnpm mutate                  every package; only changed code runs again
//   pnpm mutate content core     some packages
//   pnpm mutate --force          run every mutant again
//   pnpm mutate --raise          lift each floor in mutation.json to today's score
// A package fails when its score falls below its floor in mutation.json.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    force: { type: 'boolean', default: false },
    raise: { type: 'boolean', default: false }
  }
});
const root = join(import.meta.dirname, '..');
const floorsFile = join(root, 'mutation.json');
const floors = JSON.parse(readFileSync(floorsFile, 'utf8'));
const runner = import.meta.resolve('@stryker-mutator/vitest-runner');
const names = positionals.length > 0 ? positionals : Object.keys(floors);
const DETECTED = new Set(['Killed', 'Timeout']);
const COUNTED = new Set([...DETECTED, 'Survived', 'NoCoverage']);

/** Killed and timed-out mutants over every mutant a test could have caught. */
function score(name) {
  const report = JSON.parse(
    readFileSync(
      join(root, 'packages', name, 'node_modules/.mutation/report.json'),
      'utf8'
    )
  );
  const statuses = Object.values(report.files)
    .flatMap(file => file.mutants)
    .map(mutant => mutant.status)
    .filter(status => COUNTED.has(status));
  const detected = statuses.filter(status => DETECTED.has(status)).length;

  return statuses.length === 0 ? 100 : (100 * detected) / statuses.length;
}

const results = [];

for (const name of names) {
  if (!(name in floors))
    throw new Error(`${name} has no floor in mutation.json`);

  const { status } = spawnSync(
    'npx',
    [
      'stryker',
      'run',
      join(root, 'stryker.config.json'),
      '--plugins',
      runner,
      ...(values.force ? ['--force'] : [])
    ],
    { cwd: join(root, 'packages', name), stdio: 'inherit' }
  );

  if (status !== 0) process.exit(status ?? 1);

  results.push({ name, score: score(name), floor: floors[name] });
}

for (const { name, score, floor } of results)
  console.log(
    `${name.padEnd(16)} ${score.toFixed(2).padStart(6)}  floor ${floor}`
  );

if (values.raise) {
  for (const { name, score } of results)
    floors[name] = Math.max(floors[name], Math.floor(score));
  writeFileSync(floorsFile, `${JSON.stringify(floors, null, 2)}\n`);
}

const below = results.filter(({ score, floor }) => score < floor);

for (const { name, score, floor } of below)
  console.error(
    `${name}: mutation score ${score.toFixed(2)} is below its floor of ${floor}`
  );

process.exit(below.length > 0 ? 1 : 0);
