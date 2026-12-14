import { SiteSettings } from '@venda/contract';
import { holds, matching, maybe } from '@venda/testing';
import { Arbitrary } from 'effect';
import { expect, it } from 'vitest';
import { screenDescription, windowTitle } from '../src/site';

const saft = new SiteSettings({
  name: 'SAFT',
  url: null,
  screens: { 'content.index': 'Everything SAFT publishes.', tokens: '' },
  locales: [],
  description: null,
  logo: null,
  social: [],
  theme: { accent: null, mode: 'system' }
});

it("describes a screen in the site's words, else its plugin's, and shows none for an empty string", () => {
  expect(screenDescription(saft, 'content.index', 'Default')).toBe(
    'Everything SAFT publishes.'
  );
  expect(screenDescription(saft, 'people', 'Who signs in.')).toBe(
    'Who signs in.'
  );
  expect(screenDescription(saft, 'tokens', 'Keys.')).toBeUndefined();
  expect(screenDescription(null, 'people', undefined)).toBeUndefined();
});

it('titles windows "Page · Site", and "Page · Venda" until the site has a name', () => {
  holds(
    Arbitrary.all([
      matching(/^[A-Z][a-z]{0,9}$/),
      maybe(matching(/^[A-Z]{1,6}$/))
    ]),
    ([page, name]) => {
      const site =
        name === undefined
          ? null
          : new SiteSettings({
              name,
              url: null,
              screens: {},
              locales: [],
              description: null,
              logo: null,
              social: [],
              theme: { accent: null, mode: 'system' }
            });

      expect(windowTitle(site, page)).toBe(`${page} · ${name ?? 'Venda'}`);
    }
  );
});
