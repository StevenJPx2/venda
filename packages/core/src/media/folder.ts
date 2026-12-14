import { InvalidMedia, MEDIA_FOLDER } from '@venda/contract';
import { Effect } from 'effect';

/** A folder as it is stored: lowercase, without slashes at its ends; empty for none. */
export const folderOf = (folder: string) =>
  Effect.gen(function* () {
    const clean = folder
      .trim()
      .toLowerCase()
      .replaceAll(/^\/+|\/+$/g, '');

    if (clean !== '' && (clean.length > 100 || !MEDIA_FOLDER.test(clean)))
      return yield* new InvalidMedia({
        message:
          'A folder uses lowercase letters, digits and hyphens, with / between folders inside each other'
      });

    return clean;
  });
