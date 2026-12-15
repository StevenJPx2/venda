import { describe, expect, it } from 'vitest';
import { matchRedirect, Redirect } from '../src/redirects';

const rule = (from: string, to: string) =>
  new Redirect({ from, to, status: 301 });

describe('matchRedirect', () => {
  it('carries the rest over under a prefix', () => {
    expect(matchRedirect([rule('/blog/*', '/*')], '/blog/hello')?.to).toBe(
      '/hello'
    );
    expect(matchRedirect([rule('/blog/*', '/news/*')], '/blog/hello')?.to).toBe(
      '/news/hello'
    );
  });

  it('never makes a protocol-relative target from the carried over part', () => {
    for (const path of [
      '/blog//evil.com',
      '/blog/\\evil.com',
      '/blog/%2f%2fevil.com'
    ])
      expect(matchRedirect([rule('/blog/*', '/*')], path)?.to).not.toMatch(
        /^[\\/]{2}/
      );

    expect(matchRedirect([rule('/blog/*', '/*')], '/blog//evil.com')?.to).toBe(
      '/evil.com'
    );
    expect(matchRedirect([rule('/blog/*', '/*')], '/blog/\\evil.com')?.to).toBe(
      '/evil.com'
    );
  });

  it('keeps an exact rule and a plain target as written', () => {
    expect(matchRedirect([rule('/old', '/new')], '/old')?.to).toBe('/new');
    expect(matchRedirect([rule('/blog/*', '/*')], '/blog/x')?.to).toBe('/x');
  });
});
