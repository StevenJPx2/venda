import { holds, matching, oneOf, record } from '@venda/testing';
import { Arbitrary } from 'effect';
import { expect, it } from 'vitest';
import { withChanges } from '../src/commands/site';

const settings = Arbitrary.all({
  name: oneOf(['Hill Notes', 'Field']),
  url: oneOf(['https://hill.test', 'https://field.test']),
  screens: record(matching(/^[a-z.]{1,8}$/), matching(/^[a-z =]{0,8}$/)),
  locales: Arbitrary.array(oneOf(['en', 'fr']), { maxLength: 2 })
});

const change = Arbitrary.all([
  oneOf(['name', 'url', 'screen.a', 'screen.b.c']),
  matching(/^[ a-z=]{0,8}$/)
]);

it('applies changes in order: the last for each key wins, and a blank name or url removes it', () => {
  holds(
    Arbitrary.all([settings, Arbitrary.array(change, { maxLength: 5 })]),
    ([before, changes]) => {
      const after = withChanges(
        before,
        changes.map(([key, value]) => `${key}=${value}`)
      );
      const last = (key: string) =>
        changes.findLast(([each]) => each === key)?.[1];
      const named = (key: 'name' | 'url') => {
        const value = last(key);

        return value === undefined ? before[key] : value.trim() || null;
      };

      expect(after.name).toBe(named('name'));
      expect(after.url).toBe(named('url'));
      expect(after.screens).toEqual({
        ...before.screens,
        ...Object.fromEntries(
          changes
            .filter(([key]) => key.startsWith('screen.'))
            .map(([key, value]) => [key.slice('screen.'.length), value])
        )
      });
    }
  );
});

it('refuses anything but name, url and screen.<id>', () => {
  holds(
    Arbitrary.all([
      settings,
      oneOf([
        'title=X',
        'name',
        '=x',
        'screen=x',
        'screen.=x',
        ' name=x',
        'urls=x'
      ])
    ]),
    ([before, pair]) => {
      expect(() => withChanges(before, [pair])).toThrow(
        expect.objectContaining({ tag: 'BadArgument' })
      );
    }
  );
});
