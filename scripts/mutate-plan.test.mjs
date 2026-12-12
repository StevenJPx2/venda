import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countsOf,
  mergeShards,
  parseShard,
  planShards,
  scoreOf
} from './mutate-plan.mjs';

/** A small seeded generator, so each run tries the same inputs. */
function random(seed) {
  let state = seed;

  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;

    return state / 2147483648;
  };
}

const someFiles = next =>
  Array.from({ length: Math.floor(next() * 40) }, (_, at) => ({
    id: `pkg/src/file-${at}.ts`,
    cost: Math.floor(next() * 200)
  }));

test('puts every file in exactly one shard, the costliest share kept small', () => {
  const next = random(7);

  for (let run = 0; run < 200; run++) {
    const files = someFiles(next);
    const total = 1 + Math.floor(next() * 6);
    const shards = planShards(files, total);
    const placed = shards.flatMap(shard => shard.files).sort();
    const costs = shards.map(shard => shard.cost);
    const largest = Math.max(0, ...files.map(file => file.cost));
    const even =
      files.reduce((sum, file) => sum + file.cost, 0) / Math.max(total, 1);

    assert.equal(shards.length, total);
    assert.deepEqual(placed, files.map(file => file.id).sort());
    // Greedy splitting is never worse than an even split plus one file.
    assert.ok(Math.max(...costs) <= even + largest);
    assert.deepEqual(planShards([...files].reverse(), total), shards);
  }
});

test('scores caught over catchable, ignoring what no test could reach', () => {
  const counts = countsOf([
    'Killed',
    'Timeout',
    'Survived',
    'NoCoverage',
    'Ignored',
    'CompileError',
    'RuntimeError'
  ]);

  assert.deepEqual(counts, { detected: 2, counted: 4 });
  assert.equal(scoreOf(counts), 50);
  assert.equal(scoreOf(countsOf(['Ignored'])), 100);
});

test('reads a shard as index over total', () => {
  assert.deepEqual(parseShard('2/4'), { index: 2, total: 4 });

  for (const bad of ['0/4', '5/4', '2', '2/0', 'a/b', '1/2/3', ' 1/2'])
    assert.throws(() => parseShard(bad));
});

test('adds up every shard, and refuses a split with a shard missing', () => {
  const shard = (index, counts) => ({ shard: { index, total: 2 }, counts });
  const one = shard(1, { core: { detected: 3, counted: 4 } });
  const two = shard(2, {
    core: { detected: 1, counted: 4 },
    cli: { detected: 2, counted: 2 }
  });

  assert.deepEqual(mergeShards([one, two]), {
    core: { detected: 4, counted: 8 },
    cli: { detected: 2, counted: 2 }
  });
  assert.throws(() => mergeShards([one]));
  assert.throws(() => mergeShards([one, one]));
  assert.throws(() => mergeShards([]));
});
