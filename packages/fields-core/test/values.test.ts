import { awkwardText, holds } from '@venda/testing';
import { Arbitrary, Predicate, Schema } from 'effect';
import { expect, it } from 'vitest';
import {
  jsonText,
  jsonValue,
  numberValue,
  tagsOf,
  textOf,
  textValue
} from '../src/values';

const json = Arbitrary.schema(Schema.Json);

it('shows text as typed, and unsets the field once the input is emptied', () => {
  holds(awkwardText(20), text => {
    expect(textOf(textValue(text))).toBe(text);
    expect(textValue(text) === null).toBe(text === '');
  });
  holds(json, value => {
    expect(textOf(value)).toBe(Predicate.isString(value) ? value : '');
  });
  expect(textOf(null)).toBe('');
});

it('keeps only the text in a list of tags', () => {
  holds(json, value => {
    const tags = tagsOf(value);

    expect(tags.every(Predicate.isString)).toBe(true);

    if (Array.isArray(value))
      expect(tags).toEqual(value.filter(Predicate.isString));
    else expect(tags).toEqual([]);
  });
});

it('reads a typed number, and nothing from blank or non-numeric input', () => {
  holds(Arbitrary.schema(Schema.Finite), value => {
    expect(numberValue(value)).toBe(value);
    // Typed text loses only the sign of zero.
    expect(numberValue(String(value))).toBe(Object.is(value, -0) ? 0 : value);
  });
  holds(awkwardText(8), text => {
    const read = numberValue(text);

    if (read !== null) expect(read).toBe(Number(text));
    else expect(text === '' || !Number.isFinite(Number(text))).toBe(true);
  });

  for (const blank of ['', 'abc', 'Infinity', '1e999'])
    expect(numberValue(blank)).toBeNull();
});

it('writes any value as JSON that reads back, and blank as unset', () => {
  holds(json, value => {
    expect(jsonValue(jsonText(value))).toEqual(value);
  });
  expect(jsonText(null)).toBe('');
  holds(awkwardText(10), text => {
    const read = jsonValue(text);

    if (text.trim() === '') expect(read).toBeNull();
    else if (read !== undefined) expect(read).toEqual(JSON.parse(text));
  });
  expect(jsonValue('{')).toBeUndefined();
});
