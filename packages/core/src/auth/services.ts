// What accounts need from the host besides the database.
import {
  Context,
  type Effect,
  type Option,
  type Redacted,
  Schema
} from 'effect';

export class KeyValueError extends Schema.TaggedError<KeyValueError>()(
  'KeyValueError',
  {
    message: Schema.String,
    cause: Schema.optional(Schema.Defect())
  }
) {}

/** Short-lived strings with an expiry: sessions and sign-in attempts (KV on Workers). */
export class KeyValue extends Context.Service<
  KeyValue,
  {
    readonly get: (
      key: string
    ) => Effect.Effect<Option.Option<string>, KeyValueError>;
    readonly set: (
      key: string,
      value: string,
      ttlSeconds: number
    ) => Effect.Effect<void, KeyValueError>;
    /**
     * Adds one to a numeric counter held as a string, and returns the new
     * count. KV has no atomic increment, so a burst still racing in one
     * moment can lose counts; within one writer this is a single read and
     * write, and callers that need a hard cap check a durable store too.
     */
    readonly increment: (
      key: string,
      ttlSeconds: number
    ) => Effect.Effect<number, KeyValueError>;
    readonly remove: (key: string) => Effect.Effect<void, KeyValueError>;
  }
>()('venda/core/auth/KeyValue') {}

/**
 * The recovery owner from the install's secrets: signing in with this email
 * and password always works, as an active administrator, so access can be
 * recovered by rotating the secret.
 */
export class Owner extends Context.Service<
  Owner,
  {
    readonly email: string;
    readonly password: Redacted.Redacted;
  }
>()('venda/core/auth/Owner') {}
