// Sessions in the key-value store, keyed by the SHA-256 of their secret. Each
// records the user's session epoch when it began; raising the epoch (password,
// role or status change) ends every session at once, with no list to keep.
import { Actor, type UserId, Unauthenticated } from '@venda/contract';
import { and, eq } from 'drizzle-orm';
import { DateTime, Duration, Effect, Option, Schema } from 'effect';
import { Database } from '../database';
import { digest, randomSecret } from './crypto';
import { asUserId } from './rows';
import { apiTokens, users } from './schema';
import { KeyValue } from './services';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const SessionRecord = Schema.Struct({
  userId: Schema.String,
  epoch: Schema.Number
});

const decodeRecord = Schema.decodeUnknownOption(
  Schema.fromJsonString(SessionRecord)
);

const sessionKey = (secret: string) =>
  Effect.map(digest(secret), hash => `session:${hash}`);

const endedKey = (secret: string) =>
  Effect.map(digest(secret), hash => `session-ended:${hash}`);

// How long a sign-out tombstone is kept: long enough for a cached session
// copy elsewhere to go stale (KV reads may be cached for about a minute).
const ENDED_SECONDS = 5 * 60;

/** Where an expiring token's expiry date is kept, keyed by the token's id. */
export const tokenExpiryKey = (tokenId: string) => `token-expiry:${tokenId}`;

/** Starts a session for a user and returns its secret, for the cookie. */
export const startSession = (userId: UserId, epoch: number) =>
  Effect.gen(function* () {
    const kv = yield* KeyValue;
    const secret = yield* randomSecret;

    yield* kv.set(
      yield* sessionKey(secret),
      JSON.stringify({ userId, epoch }),
      SESSION_TTL_SECONDS
    );

    return secret;
  });

/**
 * Ends a session. Removing the key is not enough on its own: another
 * location may keep serving its cached copy for about a minute, so a
 * tombstone is left that fresh reads honour at once.
 */
export const endSession = (secret: string) =>
  Effect.gen(function* () {
    const kv = yield* KeyValue;

    yield* kv.set(yield* endedKey(secret), '1', ENDED_SECONDS);
    yield* kv.remove(yield* sessionKey(secret));
  });

// The user as they are now: a disabled user or a changed epoch ends the credential.
const activeUser = (userId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const active = and(eq(users.id, userId), eq(users.status, 'active'));
    const [row] = yield* db
      .select({ id: users.id, role: users.role, epoch: users.sessionEpoch })
      .from(users)
      .where(active);

    return Option.fromNullishOr(row);
  });

/** Who a session cookie belongs to, if it is live. */
export const actorFromSession = (secret: string) =>
  Effect.gen(function* () {
    const kv = yield* KeyValue;

    if (Option.isSome(yield* kv.get(yield* endedKey(secret))))
      return yield* new Unauthenticated();

    const record = Option.flatMap(
      yield* kv.get(yield* sessionKey(secret)),
      decodeRecord
    );

    if (Option.isNone(record)) return yield* new Unauthenticated();

    const user = yield* activeUser(record.value.userId);

    if (Option.isNone(user) || user.value.epoch !== record.value.epoch)
      return yield* new Unauthenticated();

    return new Actor({
      userId: asUserId(user.value.id),
      role: user.value.role,
      via: 'session'
    });
  });

// A token's last use is written at most once an hour, not on every request.
/** Who an API token belongs to, if it is live; records when it was last used. */
export const actorFromToken = (secret: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [token] = yield* db
      .select({
        id: apiTokens.id,
        userId: apiTokens.userId,
        lastUsedAt: apiTokens.lastUsedAt
      })
      .from(apiTokens)
      .where(eq(apiTokens.secretHash, yield* digest(secret)));

    if (token === undefined) return yield* new Unauthenticated();

    const now = yield* DateTime.now;
    const at = DateTime.formatIso(now);
    const kv = yield* KeyValue;
    const expiry = yield* kv.get(tokenExpiryKey(token.id));

    if (Option.isSome(expiry) && expiry.value <= at)
      return yield* new Unauthenticated();

    const user = yield* activeUser(token.userId);

    if (Option.isNone(user)) return yield* new Unauthenticated();

    const renewedAt = DateTime.formatIso(
      DateTime.addDuration(now, Duration.hours(-1))
    );

    if (token.lastUsedAt === null || token.lastUsedAt < renewedAt)
      yield* db
        .update(apiTokens)
        .set({ lastUsedAt: at })
        .where(eq(apiTokens.id, token.id));

    return new Actor({
      userId: asUserId(user.value.id),
      role: user.value.role,
      via: 'token'
    });
  });
