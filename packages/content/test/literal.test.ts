// Block-tag attributes and settings files hold JavaScript data, read without
// running it. Any data written in any of JavaScript's spellings reads back
// as itself; anything else is refused at its line.
import { holds, matching, oneOf } from '@venda/testing';
import { Arbitrary, Predicate, Result, Schema } from 'effect';
import { expect, it } from 'vitest';
import { markdownToDoc } from '../src';

type Json = Schema.Json;

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * A string in one of JavaScript's three quotes. Braces are escaped: Markdown
 * finds the end of an attribute by counting them.
 */
function quoted(text: string, quote: number): string {
  const json = JSON.stringify(text)
    .slice(1, -1)
    .replaceAll('{', '\\u007b')
    .replaceAll('}', '\\u007d');

  if (quote === 0) return `"${json}"`;
  if (quote === 1)
    return `'${json.replaceAll("'", "\\'").replaceAll('\\"', '"')}'`;

  return `\`${json.replaceAll('`', '\\`').replaceAll('${', '\\${')}\``;
}

/** `value` as JavaScript source, its quotes and keys chosen by `style`. */
function javascript(value: Json, style: number): string {
  if (Predicate.isString(value)) return quoted(value, style % 3);
  if (Array.isArray(value))
    return `[${value.map(item => javascript(item, style + 1)).join(', ')}]`;
  if (Predicate.isNumber(value) && Object.is(value, -0)) return '-0';
  if (value === null || Predicate.isNumber(value) || Predicate.isBoolean(value))
    return String(value);

  return `{ ${Object.entries(value)
    .map(
      ([key, item]) =>
        `${IDENTIFIER.test(key) && style % 3 === 0 ? key : quoted(key, style % 2)}: ${javascript(item, style + 1)}`
    )
    .join(', ')} }`;
}

/** What a block tag's `value` attribute holds, as Markdown reads it. */
function attribute(source: string) {
  const result = markdownToDoc(`Text\n\n<Note value={${source}} />\n`);

  return Result.map(result, doc => doc.content[1]?.attrs?.props);
}

it('reads any data back as itself, however it is spelled', () => {
  holds(
    Arbitrary.all([Arbitrary.schema(Schema.Json), oneOf([0, 1, 2, 3, 4, 5])]),
    ([value, style]) => {
      expect(Result.getOrThrow(attribute(javascript(value, style)))).toEqual({
        value
      });
    }
  );
});

// JavaScript that is not plain data.
const CODE = [
  'load()',
  'name',
  '[...items]',
  '{ ...base }',
  '{ [key]: 1 }',
  '{ 1: "one" }',
  '{ f() { return 1 } }',
  '{ get f() { return 1 } }',
  '[1, , 2]',
  '`a${b}`',
  '-"one"',
  '!true',
  '1e999',
  '/pattern/',
  'a ? 1 : 2'
] as const;

it('refuses code inside data, at its tag', () => {
  holds(
    Arbitrary.all([
      oneOf(CODE),
      matching(/^\n{0,3}$/),
      Arbitrary.schema(Schema.Json)
    ]),
    ([code, breaks, around]) => {
      const result = markdownToDoc(
        `Text\n\n<Note value={[${javascript(around, 0)},${breaks}${code}]} />\n`
      );

      if (Result.isSuccess(result)) throw new Error(`read ${code} as data`);

      expect(result.failure.line).toBe(3);
      expect(result.failure.message).not.toBe('');
    }
  );
});

it('reads negative numbers and plain template strings as data', () => {
  holds(
    Arbitrary.all([
      Arbitrary.schema(Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))),
      matching(/^[a-z ]{0,10}$/)
    ]),
    ([generated, text]) => {
      // -0 prints as 0.
      const number = generated + 0;

      expect(Result.getOrThrow(attribute(`[-${number}, \`${text}\`]`))).toEqual(
        {
          value: [-number, text]
        }
      );
    }
  );
});
