// Comments: readers post them on published entries of collections whose
// model says `comments: true`; each waits for an administrator or editor to
// approve it, and only approved ones are public.
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from 'effect/http-api';
import { Authentication, Forbidden } from './auth';

export const CommentStatus = Schema.Literals(['pending', 'approved', 'spam']);

export type CommentStatus = typeof CommentStatus.Type;

const text = (min: number, max: number) =>
  Schema.String.check(
    Schema.isMinLength(min, { expected: `at least ${min} characters` }),
    Schema.isMaxLength(max, { expected: `at most ${max} characters` })
  );

/** An approved comment, as sites show it. */
export class PublicComment extends Schema.Class<PublicComment>(
  'venda/PublicComment'
)({
  id: Schema.Int,
  name: Schema.String,
  body: Schema.String,
  createdAt: Schema.String
}) {}

/** A comment as moderators see it, with the address its writer gave. */
export class Comment extends Schema.Class<Comment>('venda/Comment')({
  id: Schema.Int,
  collection: Schema.String,
  slug: Schema.String,
  name: Schema.String,
  email: Schema.NullOr(Schema.String),
  body: Schema.String,
  status: CommentStatus,
  createdAt: Schema.String
}) {}

export const NewComment = Schema.Struct({
  name: text(1, 100),
  email: Schema.optionalKey(text(3, 200)),
  body: text(1, 5000),
  // A field people leave empty and bots fill in; such a comment is dropped.
  website: Schema.optionalKey(Schema.String)
});

export class CommentsClosed extends Schema.TaggedError<CommentsClosed>()(
  'CommentsClosed',
  { collection: Schema.String, slug: Schema.String },
  { httpApiStatus: 404 }
) {}

export class CommentNotFound extends Schema.TaggedError<CommentNotFound>()(
  'CommentNotFound',
  { id: Schema.Int },
  { httpApiStatus: 404 }
) {}

export class TooManyComments extends Schema.TaggedError<TooManyComments>()(
  'TooManyComments',
  {},
  { httpApiStatus: 429 }
) {}

const entry = { collection: Schema.String, slug: Schema.String };
const id = { id: Schema.NumberFromString.check(Schema.isInt()) };

export class CommentsApi extends HttpApiGroup.make('comments').add(
  HttpApiEndpoint.get('list', '/content/:collection/:slug/comments', {
    params: entry,
    success: Schema.Array(PublicComment),
    error: CommentsClosed
  }),
  HttpApiEndpoint.post('post', '/content/:collection/:slug/comments', {
    params: entry,
    payload: NewComment,
    success: Schema.Struct({ status: CommentStatus }).pipe(
      HttpApiSchema.status(202)
    ),
    error: [CommentsClosed, TooManyComments]
  })
) {}

export class CommentModerationApi extends HttpApiGroup.make('moderation')
  .add(
    // Newest first, 100 at a time, before `before` when given.
    HttpApiEndpoint.get('list', '/admin/comments', {
      query: {
        status: Schema.optional(CommentStatus),
        before: Schema.optional(Schema.NumberFromString)
      },
      success: Schema.Array(Comment),
      error: Forbidden
    }),
    HttpApiEndpoint.post('set', '/admin/comments/:id', {
      params: id,
      payload: Schema.Struct({ status: CommentStatus }),
      success: Comment,
      error: [Forbidden, CommentNotFound]
    }),
    HttpApiEndpoint.delete('remove', '/admin/comments/:id', {
      params: id,
      success: HttpApiSchema.NoContent,
      error: [Forbidden, CommentNotFound]
    })
  )
  .middleware(Authentication) {}
