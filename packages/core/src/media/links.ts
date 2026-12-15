// Upload links: a URL that takes one file by PUT for an hour, with no
// sign-in, for scripts, CI and site forms. Only the secret's SHA-256 is kept.
// The file counts as the creating person's upload, into the link's folder.
import { name, type Named } from '@gdp-ts/core';
import { UploadLink, UploadLinkNotFound, UserId } from '@venda/contract';
import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import { DateTime, Duration, Effect } from 'effect';
import { digest, randomSecret } from '../auth/crypto';
import type { CanEditFiles } from '../auth/proofs/can-edit-files';
import { Database } from '../database';
import { folderOf } from './folder';
import { uploadMedia } from './media';
import { mediaUploadLinks } from './schema';

const LINK_LIFE = Duration.hours(1);

export const createUploadLink = <A>(
  user: Named<A, UserId>,
  folder: string,
  origin: string,
  _proof: CanEditFiles<A>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const secret = yield* randomSecret;
    const now = yield* DateTime.now;
    const expiresAt = DateTime.formatIso(DateTime.addDuration(now, LINK_LIFE));

    // Links past their hour are of no use; each new one clears them away.
    yield* db
      .delete(mediaUploadLinks)
      .where(lte(mediaUploadLinks.expiresAt, DateTime.formatIso(now)));
    yield* db.insert(mediaUploadLinks).values({
      id: yield* digest(secret),
      createdBy: user.value,
      folder: yield* folderOf(folder),
      expiresAt
    });

    return new UploadLink({
      url: `${origin}/api/media/uploads/${secret}`,
      expiresAt
    });
  });

/** Takes the link's one file; the link is spent unless the file is refused. */
export const uploadByLink = (
  secret: string,
  file: {
    readonly name: string;
    readonly type: string;
    readonly bytes: Uint8Array;
  },
  origin: string
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const id = yield* digest(secret);
    const now = DateTime.formatIso(yield* DateTime.now);
    const [link] = yield* db
      .update(mediaUploadLinks)
      .set({ usedAt: now })
      .where(
        and(
          eq(mediaUploadLinks.id, id),
          isNull(mediaUploadLinks.usedAt),
          gt(mediaUploadLinks.expiresAt, now)
        )
      )
      .returning();

    if (link === undefined) return yield* new UploadLinkNotFound();

    return yield* name(UserId.make(link.createdBy), user =>
      uploadMedia(user, { ...file, folder: link.folder }, origin)
    ).pipe(
      Effect.tapError(() =>
        db
          .update(mediaUploadLinks)
          .set({ usedAt: null })
          .where(eq(mediaUploadLinks.id, id))
      )
    );
  });
