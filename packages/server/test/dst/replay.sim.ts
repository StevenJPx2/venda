import { expect, it } from 'vitest';
import { simulate } from './run';

it('replays a seed exactly', async () => {
  const first = await simulate(7);
  const second = await simulate(7);

  expect(second.trace).toEqual(first.trace);
});
