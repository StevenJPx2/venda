// `venda init`: a content folder to start a site from: site.ts, a posts
// collection with one post, and a pages collection. `venda import` brings it
// into a new site. Works offline, and never writes over a file.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { report } from '../context';
import { CliFailure } from '../failure';

const STARTER: ReadonlyArray<readonly [string, string]> = [
  [
    'site.ts',
    `import { defineSite } from 'venda';

export default defineSite({
  name: 'My site'
});
`
  ],
  [
    'posts/config.ts',
    `import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Posts',
  kind: 'posts',
  fields: {
    title: { type: 'text', required: true, max: 120 },
    excerpt: { type: 'textarea', max: 300 },
    body: { type: 'richtext', required: true }
  }
});
`
  ],
  [
    'posts/hello-world.md',
    `---
title: Hello, world
excerpt: The first post.
---

Write here, in the admin or in this file.
`
  ],
  [
    'pages/config.ts',
    `import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Pages',
  kind: 'pages',
  fields: {
    title: { type: 'text', required: true, max: 80 },
    body: { type: 'richtext', required: true }
  }
});
`
  ]
];

export async function init(dir: string) {
  const existing = await readdir(dir).catch(() => []);

  if (existing.length > 0)
    throw new CliFailure(
      'BadArgument',
      `${dir} is not empty; init writes only into a new or empty folder`
    );

  for (const [path, text] of STARTER) {
    const full = join(dir, path);

    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, text);
  }

  const paths = STARTER.map(([path]) => path);

  return report(
    `Wrote ${paths.length} files to ${dir}. Next: venda import ${dir}`,
    { dir, files: paths }
  );
}
