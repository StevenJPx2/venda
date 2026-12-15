// Mutation tests: Stryker changes the code a little at a time, and the
// package's unit tests must notice each change.
//   pnpm mutate:paused                  every package; only changed code runs again
//   pnpm mutate:paused content core     some packages
//   pnpm mutate:paused --force          run every mutant again (and time each package)
//   pnpm mutate:paused --raise          lift each floor in mutation.json to today's score
//   pnpm mutate:paused --shard 2/4 --counts out.json
//                                only this shard's files; write its counts, check nothing
//   pnpm mutate:paused --merge a.json b.json ...
//                                add up every shard's counts and check the floors
// A package fails when its score falls below its floor in mutation.json.
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, totalmem } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  countsOf,
  mergeShards,
  parseShard,
  planShards,
  scoreOf
} from './mutate-plan.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    force: { type: 'boolean', default: false },
    raise: { type: 'boolean', default: false },
    shard: { type: 'string' },
    counts: { type: 'string' },
    merge: { type: 'boolean', default: false }
  }
});
const root = join(import.meta.dirname, '..');
const settingsFile = join(root, 'mutation.json');
const settings = JSON.parse(readFileSync(settingsFile, 'utf8'));
const GiB = 1024 ** 3;

// One core for Stryker itself, and about 1 GiB for each test process.
const workers = Math.max(
  1,
  Math.min(availableParallelism() - 1, Math.floor(totalmem() / GiB) - 2)
);

const packageDir = name => join(root, 'packages', name);

/** The files Stryker mutates in a package, as stryker.config.mjs picks them. */
const sources = name =>
  globSync('src/**/*.ts', { cwd: packageDir(name) })
    .filter(file => !file.endsWith('.d.ts') && file !== join('src', 'index.ts'))
    .sort();

/** Each file's share of its package's measured seconds, by its size. */
function costedFiles(name) {
  const files = sources(name).map(file => ({
    id: `${name}:${file}`,
    bytes: statSync(join(packageDir(name), file)).size
  }));
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const seconds = settings[name]?.seconds ?? 1;

  return files.map(({ id, bytes: size }) => ({
    id,
    cost: (seconds * size) / Math.max(bytes, 1)
  }));
}

/** Runs Stryker in one package and returns its counts. */
function mutate(name, files, incrementalFile) {
  const started = Date.now();
  const { status } = spawnSync(
    'npx',
    [
      'stryker',
      'run',
      join(root, 'stryker.config.mjs'),
      '--plugins',
      import.meta.resolve('@stryker-mutator/vitest-runner'),
      '--concurrency',
      String(workers),
      ...(files ? ['--mutate', files.join(',')] : []),
      ...(incrementalFile ? ['--incrementalFile', incrementalFile] : []),
      ...(values.force ? ['--force'] : [])
    ],
    { cwd: packageDir(name), stdio: 'inherit' }
  );

  if (status !== 0) process.exit(status ?? 1);

  const report = JSON.parse(
    readFileSync(
      join(packageDir(name), 'node_modules/.mutation/report.json'),
      'utf8'
    )
  );

  return {
    counts: countsOf(
      Object.values(report.files)
        .flatMap(file => file.mutants)
        .map(mutant => mutant.status)
    ),
    seconds: Math.round((Date.now() - started) / 1000)
  };
}

/** Runs only this shard's files, package by package, and writes their counts. */
function runShard(names) {
  const shard = parseShard(values.shard);
  const mine = new Set(
    planShards(names.flatMap(costedFiles), shard.total)[shard.index - 1]?.files
  );
  const counts = {};

  for (const name of names) {
    const files = sources(name).filter(file => mine.has(`${name}:${file}`));

    if (files.length > 0)
      counts[name] = mutate(
        name,
        files,
        `node_modules/.mutation/incremental-${shard.index}of${shard.total}.json`
      ).counts;
  }

  writeFileSync(
    values.counts ?? join(root, 'node_modules/.mutation-counts.json'),
    `${JSON.stringify({ shard, counts })}\n`
  );
}

/** Prints each package's score; false if one is below its floor. */
function judge(counts, names) {
  const missing = names.filter(name => !(name in counts));

  if (missing.length > 0)
    throw new Error(`No mutation results for ${missing.join(', ')}`);

  const results = names.map(name => ({
    name,
    score: scoreOf(counts[name]),
    floor: settings[name].floor
  }));

  for (const { name, score, floor } of results)
    console.log(
      `${name.padEnd(16)} ${score.toFixed(2).padStart(6)}  floor ${floor}`
    );

  const below = results.filter(({ score, floor }) => score < floor);

  for (const { name, score, floor } of below)
    console.error(
      `${name}: mutation score ${score.toFixed(2)} is below its floor of ${floor}`
    );

  return below.length === 0;
}

/** Runs whole packages, then checks (and may raise) their floors. */
function runPackages(names) {
  const counts = {};

  for (const name of names) {
    const result = mutate(name);

    counts[name] = result.counts;

    if (values.force) settings[name].seconds = result.seconds;
    if (values.raise)
      settings[name].floor = Math.max(
        settings[name].floor,
        Math.floor(scoreOf(result.counts))
      );
  }

  if (values.force || values.raise)
    writeFileSync(settingsFile, `${JSON.stringify(settings, null, 2)}\n`);

  return judge(counts, names);
}

const names =
  positionals.length > 0 && !values.merge ? positionals : Object.keys(settings);

for (const name of names)
  if (!(name in settings))
    throw new Error(`${name} has no floor in mutation.json`);

if (values.merge)
  process.exit(
    judge(
      mergeShards(
        positionals.map(file => JSON.parse(readFileSync(file, 'utf8')))
      ),
      names
    )
      ? 0
      : 1
  );
else if (values.shard) runShard(names);
else process.exit(runPackages(names) ? 0 : 1);
