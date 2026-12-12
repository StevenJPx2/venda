import { expect, it } from 'vitest';
import { typeName, typesText } from '../src/commands/types';

it('names a collection type from its folder', () => {
  expect(typeName('journal')).toBe('JournalData');
  expect(typeName('case-studies')).toBe('CaseStudiesData');
});

it('writes one interface per collection, with optional and chosen values', () => {
  const text = typesText(
    new Map([
      [
        'notes',
        {
          name: 'Notes',
          kind: 'posts',
          titleField: 'title',
          bodyField: 'body',
          fields: {
            title: { type: 'text', required: true },
            mood: { type: 'select', options: ['calm', 'busy'], label: 'Mood' },
            body: { type: 'richtext' }
          }
        }
      ]
    ])
  );

  expect(text).toContain('export interface NotesData {');
  expect(text).toContain('  title: string;');
  expect(text).toContain('  /** Mood */\n  mood?: "calm" | "busy";');
  expect(text).toContain('  body?: RichTextDoc;');
  expect(text).toContain('  "notes": NotesData;');
});
