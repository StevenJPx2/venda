import { execFileSync } from 'node:child_process';
import { awkwardText, holdsAsync } from '@venda/testing';
import { expect, it } from 'vitest';
import { textSha } from '../src';

/** What git itself says the file's SHA is. */
const gitSays = (text: string) =>
  execFileSync('git', ['hash-object', '--stdin'], {
    input: text,
    encoding: 'utf8'
  }).trim();

it('gives a file the SHA git gives it', async () => {
  await holdsAsync(
    awkwardText(60),
    async text => {
      expect(await textSha(text)).toBe(gitSays(text));
    },
    { runs: 40 }
  );
});
