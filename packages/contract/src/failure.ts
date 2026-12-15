// What a failed API call carries back to a client: its error tag and, when
// the server sent words of its own, those words. One decoder for every
// client, so the admin and the CLI read failures the same way.
import { Option, Schema } from 'effect';

const FailureFields = Schema.Struct({
  _tag: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
  message: Schema.optionalKey(Schema.String),
  path: Schema.optionalKey(Schema.String),
  // A conflict names the file's current SHA; null when the file is gone.
  sha: Schema.optionalKey(Schema.NullOr(Schema.String))
});

const decode = Schema.decodeUnknownOption(FailureFields);

/** The fields of an API failure, as the clients read them. */
export interface ApiFailureFields {
  /** The error's tag, when the failure carries one. */
  readonly tag: string | undefined;
  /** The server's reason, when it sent one. */
  readonly reason: string | undefined;
  /** The server's own message, when it sent one. */
  readonly message: string | undefined;
  /** The file a failure names, when it names one. */
  readonly path: string | undefined;
  /** That file's current SHA, when the failure carries it. */
  readonly sha: string | undefined;
}

/** An API failure's fields, read with Schema; a failure with none carries no tag. */
export function failureFields(cause: unknown): ApiFailureFields {
  return Option.match(decode(cause), {
    onNone: () => ({
      tag: undefined,
      reason: undefined,
      message: undefined,
      path: undefined,
      sha: undefined
    }),
    onSome: fields => ({
      tag: fields._tag,
      reason: fields.reason,
      message: fields.message,
      path: fields.path,
      sha: fields.sha ?? undefined
    })
  });
}
