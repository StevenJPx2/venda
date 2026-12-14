// Files into the media library from the command line: upload some, or make
// an upload link that takes one file without a sign-in, for an hour.
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { request } from '../client';
import { plural, report, type Context } from '../context';
import { CliFailure } from '../failure';

// The types the library takes, by extension.
const TYPES = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.avif', 'image/avif'],
  ['.svg', 'image/svg+xml'],
  ['.pdf', 'application/pdf'],
  ['.mp3', 'audio/mpeg'],
  ['.m4a', 'audio/mp4'],
  ['.wav', 'audio/wav'],
  ['.ogg', 'audio/ogg'],
  ['.mp4', 'video/mp4'],
  ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm']
]);

function typeOf(path: string) {
  const type = TYPES.get(extname(path).toLowerCase());

  if (type === undefined)
    throw new CliFailure(
      'BadArgument',
      `${path}: the library takes images, PDFs, audio and video (${[...TYPES.keys()].join(' ')})`
    );

  return type;
}

export async function mediaUpload(
  context: Context,
  paths: ReadonlyArray<string>,
  folder: string | undefined
) {
  if (paths.length === 0)
    throw new CliFailure('BadArgument', 'Missing the files to upload');

  const items = [];

  for (const path of paths)
    items.push(
      await request(
        context.api.media.upload({
          query: { name: basename(path), type: typeOf(path), folder },
          payload: new Uint8Array(await readFile(path))
        })
      )
    );

  return report(
    [
      `Uploaded ${plural(items.length, 'file')}`,
      ...items.map(item => `  ${item.url}`)
    ].join('\n'),
    items.map(item => ({ id: item.id, name: item.name, url: item.url }))
  );
}

export async function mediaLink(context: Context, folder: string | undefined) {
  const link = await request(
    context.api.media.uploadLink({ payload: { folder } })
  );

  return report(
    [
      `Takes one file until ${link.expiresAt}:`,
      `  curl -T <file> -H "Content-Type: application/octet-stream" "${link.url}?name=<name>&type=<type>"`
    ].join('\n'),
    { url: link.url, expiresAt: link.expiresAt }
  );
}
