import { holds } from '@venda/testing';
import { Arbitrary, Schema } from 'effect';
import { OpenApi } from 'effect/http-api';
import { describe, expect, it } from 'vitest';
import { HealthStatus, VendaApi } from '../src';

describe('HealthStatus', () => {
  const decode = Schema.decodeUnknownSync(HealthStatus);

  it('accepts exactly a true ok with a version', () => {
    holds(
      Arbitrary.all({
        ok: Arbitrary.schema(Schema.Boolean),
        version: Arbitrary.schema(Schema.optional(Schema.String))
      }),
      payload => {
        if (payload.ok && payload.version !== undefined)
          expect(decode(payload)).toEqual(
            new HealthStatus({ ok: true, version: payload.version })
          );
        else expect(() => decode(payload)).toThrow();
      }
    );
  });
});

describe('VendaApi', () => {
  const spec = OpenApi.fromApi(VendaApi);
  const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
  const operations = Object.entries(spec.paths).flatMap(([path, item]) =>
    METHODS.flatMap(method => {
      const operation = item[method];

      return operation === undefined
        ? []
        : [{ path, security: operation.security }];
    })
  );

  // Open to anyone: the health check, what a site reads (entries, their
  // comments, redirects and previews), signing in, accepting an invitation,
  // and putting a file through an upload link.
  const OPEN =
    /^\/api\/(health|site|content\/|redirects|preview\/|media\/uploads\/|auth\/sign-in|join\/)/;

  it('serves every path under /api', () => {
    expect(operations.length).toBeGreaterThan(0);

    for (const { path } of operations)
      expect(path.startsWith('/api/')).toBe(true);
  });

  it('asks for a session cookie or a bearer token everywhere but the open paths', () => {
    expect(spec.components.securitySchemes).toMatchObject({
      session: { type: 'apiKey', in: 'cookie' },
      token: { type: 'http', scheme: 'Bearer' }
    });

    for (const { path, security } of operations)
      expect(security ?? []).toEqual(
        OPEN.test(path) ? [] : [{ token: [] }, { session: [] }]
      );
  });
});
