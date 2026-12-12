import { expect, it } from 'vitest';
import { readingText } from '../src/reading';

it('counts words and rounds the minutes, at least one', () => {
  expect(readingText(0)).toBe('No words yet');
  expect(readingText(1)).toBe('1 word · 1 min read');
  expect(readingText(1204)).toBe('1,204 words · 5 min read');
});
