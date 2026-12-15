import { awkwardText, holds, matching, oneOf } from '@venda/testing';
import { Arbitrary, Predicate, Schema } from 'effect';
import { expect, it } from 'vitest';
import { slugOf } from '@venda/contract';
import {
  cellText,
  dayText,
  entryTitle,
  fieldText,
  rowStatus,
  stateLabel
} from '../src/text';

const json = Arbitrary.schema(Schema.Json);

const t = (key: string) => key;

const word = matching(/^[a-z0-9]{1,8}$/);

it('titles an entry by its title field, or its filename when that is blank or not text', () => {
  holds(
    Arbitrary.all([
      word,
      oneOf(['title', 'heading']),
      json,
      Arbitrary.schema(Schema.Boolean)
    ]),
    ([slug, field, value, named]) => {
      const entry = { slug, data: { heading: value } };
      const usable =
        named &&
        field === 'heading' &&
        Predicate.isString(value) &&
        value.trim() !== '';

      expect(entryTitle(entry, named ? field : null)).toBe(
        usable ? value : slug
      );
    }
  );
});

it('shows text as written, a list of text as a list, and anything else as JSON that reads back', () => {
  holds(json, value => {
    const text = fieldText(value);

    if (Predicate.isString(value)) expect(text).toBe(value);
    else if (Array.isArray(value) && value.every(Predicate.isString))
      expect(text).toBe(value.join(', '));
    else expect(JSON.parse(text)).toEqual(value);
  });
});

it('leaves a missing cell blank, tells a switch apart, and shows the rest as fieldText does', () => {
  expect(cellText(undefined, t)).toBe('');
  expect(cellText(null, t)).toBe('');
  expect(cellText(true, t)).not.toBe(cellText(false, t));
  expect(cellText(true, t)).not.toBe('');
  expect(cellText(false, t)).not.toBe('');

  holds(json, value => {
    if (value !== null && !Predicate.isBoolean(value))
      expect(cellText(value, t)).toBe(fieldText(value));
  });
});

it('suggests a slug of lowercase words joined by hyphens, accents dropped', () => {
  holds(awkwardText(100), title => {
    const slug = slugOf(title);

    expect(slug).toMatch(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slugOf(slug)).toBe(slug);
    expect(slugOf(title.toUpperCase())).toBe(slugOf(title.toLowerCase()));
  });

  holds(Arbitrary.array(word, { minLength: 1, maxLength: 6 }), words => {
    expect(slugOf(` ${words.join(' , ').toUpperCase()}! `)).toBe(
      words.join('-')
    );
  });

  expect(slugOf('Café Résumé')).toBe(slugOf('Cafe Resume'));
});

it("names each state differently, and puts unpublished work before the file's state", () => {
  const states = ['published', 'draft', 'future'] as const;
  const labels = states.map(state => stateLabel(state, t));

  expect(new Set(labels).size).toBe(states.length);
  expect(labels.every(label => label !== '')).toBe(true);

  holds(
    Arbitrary.all([oneOf(states), oneOf(['none', 'new', 'changes'])]),
    ([state, copy]) => {
      const row = rowStatus({ state, copy }, t);

      expect(row.state).toBe(copy === 'none' ? state : 'draft');

      if (copy === 'none') expect(row.label).toBe(stateLabel(state, t));
      else expect(labels).not.toContain(row.label);
    }
  );
  expect(rowStatus({ state: 'draft', copy: 'new' }, t).label).not.toBe(
    rowStatus({ state: 'draft', copy: 'changes' }, t).label
  );
});

it('gives list rows the day and year, and nothing when undated', () => {
  holds(
    matching(
      /^20[0-9]{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|1[0-9]|2[0-8])T12:00:00\.000Z$/
    ),
    iso => {
      const date = new Date(iso);
      const text = dayText(iso, 'en-GB');

      expect(text).toContain(String(date.getUTCFullYear()));
      expect(text.split(' ')[0]).toBe(String(date.getUTCDate()));
    }
  );
  expect(dayText(null)).toBe('');
});
