import { createHash } from 'node:crypto';
import { awkwardText, holds, holdsAsync, matching } from '@venda/testing';
import { Arbitrary, Effect } from 'effect';
import { expect, it } from 'vitest';
import {
  digest,
  hashPassword,
  randomSecret,
  sameSecret,
  verifyPassword
} from '../src/auth/crypto';

const run = <A>(effect: Effect.Effect<A>) => Effect.runPromise(effect);

it('verifies a password against its own hash only', async () => {
  await holdsAsync(
    Arbitrary.all([awkwardText(20), awkwardText(20)]),
    async ([password, other]) => {
      const stored = await run(hashPassword(password));

      expect(await run(verifyPassword(password, stored))).toBe(true);
      expect(await run(verifyPassword(other, stored))).toBe(other === password);
    },
    { runs: 6 }
  );
});

it('salts each hash, so one password never hashes the same twice', async () => {
  const [a, b] = await Promise.all([
    run(hashPassword('same password')),
    run(hashPassword('same password'))
  ]);

  expect(a).not.toBe(b);
});

it('refuses a stored hash that was tampered with', async () => {
  const stored = await run(hashPassword('a long password'));
  const parts = stored.split('$');

  await holdsAsync(
    Arbitrary.all([matching(/^[0-3]$/), matching(/^[0-9a-z$]{0,3}$/)]),
    async ([part, junk]) => {
      const index = Number(part);
      const changed = parts.map((each, at) =>
        at === index ? `${each}${junk === '' ? 'x' : junk}` : each
      );

      expect(
        await run(verifyPassword('a long password', changed.join('$')))
      ).toBe(false);
    },
    { runs: 8 }
  );
});

it('compares secrets byte for byte', () => {
  holds(Arbitrary.all([awkwardText(12), awkwardText(12)]), ([a, b]) => {
    expect(sameSecret(a, b)).toBe(a === b);
    expect(sameSecret(a, a)).toBe(true);
    expect(sameSecret(a, `${a}${b}x`)).toBe(false);
  });
});

it('stores secrets as their SHA-256', async () => {
  await holdsAsync(awkwardText(30), async secret => {
    expect(await run(digest(secret))).toBe(
      createHash('sha256').update(secret).digest('hex')
    );
  });
});

it('makes URL-safe secrets of 32 random bytes, never the same twice', async () => {
  const secrets = await Promise.all(
    Array.from({ length: 50 }, () => run(randomSecret))
  );

  expect(new Set(secrets).size).toBe(secrets.length);

  for (const secret of secrets) {
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(secret, 'base64url')).toHaveLength(32);
  }
});
