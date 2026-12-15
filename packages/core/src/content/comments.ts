// Readers' comments (contract comments.ts): posted on published entries of
// collections whose model allows them, pending until a moderator approves
// them. A reader's address may post a few in a while, no more.
import {
  Comment,
  CommentNotFound,
  CommentsClosed,
  PublicComment,
  TooManyComments,
  type CommentStatus,
  type NewComment
} from '@venda/contract';
import { and, asc, desc, eq, lt } from 'drizzle-orm';
import { DateTime, Effect, Option } from 'effect';
import { addressBucket } from '../address';
import type { CanModerateComments } from '../auth/proofs/can-moderate-comments';
import { KeyValue } from '../auth/services';
import { Database } from '../database';
import { published } from './read';
import { contentComments, contentEntries } from './schema';
import { modelOf } from './tables';

// A reader's address may post this many comments in the window.
const POSTS_PER_WINDOW = 5;
const WINDOW_SECONDS = 10 * 60;
// Pending comments one entry may wait with; past this, posting is refused
// until a moderator clears the queue. This is the hard cap behind the
// best-effort KV counter above.
const PENDING_PER_ENTRY = 500;
// Comments an entry shows at most, oldest first; a moderator page's size.
const SHOWN = 500;
const PAGE = 100;

interface EntryAt {
  readonly collection: string;
  readonly slug: string;
}

/** Fails unless the entry is published and its collection takes comments. */
const requireOpen = (entry: EntryAt) =>
  Effect.gen(function* () {
    const model = Option.getOrUndefined(yield* modelOf(entry.collection));
    const db = yield* Database;
    const now = DateTime.formatIso(yield* DateTime.now);
    const [live] = model?.comments
      ? yield* db
          .select({ slug: contentEntries.slug })
          .from(contentEntries)
          .where(
            and(
              published(entry.collection, now),
              eq(contentEntries.slug, entry.slug)
            )
          )
      : [];

    if (live === undefined) return yield* new CommentsClosed(entry);
  });

/** The entry's approved comments, oldest first. */
export const listPublicComments = (entry: EntryAt) =>
  Effect.gen(function* () {
    yield* requireOpen(entry);

    const db = yield* Database;
    const rows = yield* db
      .select()
      .from(contentComments)
      .where(
        and(
          eq(contentComments.collection, entry.collection),
          eq(contentComments.slug, entry.slug),
          eq(contentComments.status, 'approved')
        )
      )
      .orderBy(asc(contentComments.id))
      .limit(SHOWN);

    return rows.map(
      row =>
        new PublicComment({
          id: row.id,
          name: row.name,
          body: row.body,
          createdAt: row.createdAt
        })
    );
  });

/**
 * Counts a post from `address`'s bucket; fails past the window's limit.
 * The KV increment is one read and one write in this isolate, but KV has
 * no atomic counter and reads may be cached across locations, so a racing
 * burst can still overshoot a little. The per-entry pending cap below is
 * the durable backstop.
 */
const countPost = (address: string) =>
  Effect.gen(function* () {
    const kv = yield* KeyValue;
    const posts = yield* kv.increment(
      `comment-posts:${addressBucket(address)}`,
      WINDOW_SECONDS
    );

    if (posts > POSTS_PER_WINDOW) return yield* new TooManyComments();
  });

/** Fails when the entry already waits with the most pending comments. */
const requireRoom = (entry: EntryAt) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const waiting = yield* db
      .select({ id: contentComments.id })
      .from(contentComments)
      .where(
        and(
          eq(contentComments.collection, entry.collection),
          eq(contentComments.slug, entry.slug),
          eq(contentComments.status, 'pending')
        )
      )
      .limit(PENDING_PER_ENTRY + 1);

    if (waiting.length > PENDING_PER_ENTRY) return yield* new TooManyComments();
  });

/** Takes a reader's comment, pending; one a bot filled the hidden field of is dropped. */
export const postComment = (
  entry: EntryAt,
  input: typeof NewComment.Type,
  address: string
) =>
  Effect.gen(function* () {
    yield* requireOpen(entry);
    yield* countPost(address);

    if (input.website) return { status: 'pending' as const };

    yield* requireRoom(entry);

    const db = yield* Database;

    yield* db.insert(contentComments).values({
      collection: entry.collection,
      slug: entry.slug,
      name: input.name.trim(),
      email: input.email?.trim() ?? null,
      body: input.body.trim(),
      createdAt: DateTime.formatIso(yield* DateTime.now)
    });

    return { status: 'pending' as const };
  });

const commentOf = (row: typeof contentComments.$inferSelect) =>
  new Comment(row);

/** Comments newest first, of one status when given, before `before` when given. */
export const listComments = <U>(
  status: CommentStatus | undefined,
  before: number | undefined,
  _proof: CanModerateComments<U>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* db
      .select()
      .from(contentComments)
      .where(
        and(
          status === undefined ? undefined : eq(contentComments.status, status),
          before === undefined ? undefined : lt(contentComments.id, before)
        )
      )
      .orderBy(desc(contentComments.id))
      .limit(PAGE);

    return rows.map(commentOf);
  });

export const setCommentStatus = <U>(
  id: number,
  status: CommentStatus,
  _proof: CanModerateComments<U>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db
      .update(contentComments)
      .set({ status })
      .where(eq(contentComments.id, id))
      .returning();

    if (row === undefined) return yield* new CommentNotFound({ id });

    return commentOf(row);
  });

export const deleteComment = <U>(id: number, _proof: CanModerateComments<U>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* db
      .delete(contentComments)
      .where(eq(contentComments.id, id))
      .returning({ id: contentComments.id });

    if (row === undefined) return yield* new CommentNotFound({ id });
  });
