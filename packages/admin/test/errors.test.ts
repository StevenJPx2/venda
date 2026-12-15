import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { errorsEn } from '../src/messages/errors-en';
import { errorsFr } from '../src/messages/errors-fr';

// Every tag the contract declares, read from its source, so a new error
// without words in both languages fails here.
const contractTags = () => {
  const dir = join(import.meta.dirname, '../../contract/src');
  const tags = new Set<string>();

  for (const file of readdirSync(dir).filter(name => name.endsWith('.ts')))
    for (const match of readFileSync(join(dir, file), 'utf8').matchAll(
      /class (\w+) extends Schema\.TaggedError/g
    ))
      if (match[1]) tags.add(match[1]);

  return [...tags].sort();
};

const worded = (words: Readonly<Record<string, string>>) =>
  Object.keys(words)
    .map(key => key.slice('errors.'.length))
    .filter(tag => tag !== 'Unavailable' && tag !== 'failed')
    .sort();

it('gives every contract error English and French words, and no others', () => {
  expect(contractTags().length).toBeGreaterThan(0);
  expect(worded(errorsEn)).toEqual(contractTags());
  expect(worded(errorsFr)).toEqual(contractTags());
});

it('gives each error its own words in both languages', () => {
  expect(new Set(Object.values(errorsEn)).size).toBe(
    Object.keys(errorsEn).length
  );
  expect(new Set(Object.values(errorsFr)).size).toBe(
    Object.keys(errorsFr).length
  );
});
