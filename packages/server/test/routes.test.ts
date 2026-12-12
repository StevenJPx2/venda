// Every admin route through HTTP, checked by what it changes and returns.
import {
  ApiToken,
  ContentFile,
  CreatedToken,
  FileRevision,
  FileText,
  Invitation,
  PublicEntry,
  SiteDocument,
  TrashPage,
  WorkingCopy
} from '@venda/contract';
import { Schema } from 'effect';
import { createStorage } from 'unstorage';
import memoryDriver from 'unstorage/drivers/memory';
import { expect, it } from 'vitest';
import { OWNER, startApp } from './support';

const BLOG =
  "export default defineCollection({ name: 'Blog', kind: 'posts', fields: { title: { type: 'text', required: true }, body: { type: 'richtext' } } });";

async function site() {
  const files = createStorage({ driver: memoryDriver() });

  await files.setItemRaw('blog/config.ts', BLOG);
  await files.setItemRaw('blog/hello.md', '---\ntitle: Hello\n---\n\nHi.\n');

  const { app } = await startApp(files);

  const call = (
    path: string,
    cookie = '',
    method = 'GET',
    body?: Schema.Json
  ) => {
    const init: RequestInit = {
      method,
      headers: { cookie, 'content-type': 'application/json' }
    };

    if (body !== undefined) init.body = JSON.stringify(body);

    return app.fetch(new Request(`http://venda.test/api${path}`, init));
  };

  /** The answer decoded as `schema`, after checking it succeeded. */
  const ok = async <A, I>(
    schema: Schema.Codec<A, I>,
    answer: Promise<Response>
  ) => {
    const response = await answer;
    const text = await response.text();

    expect(response.status, text).toBeLessThan(300);

    return Schema.decodeUnknownSync(Schema.fromJsonString(schema))(text);
  };

  const owner =
    (await call('/auth/sign-in', '', 'POST', OWNER)).headers
      .getSetCookie()[0]
      ?.split(';')[0] ?? '';

  return { call, ok, owner };
}

const ENTRY = '/admin/collections/blog/entries';

it('walks an entry from creation through publish, unpublish, trash and restore', async () => {
  const { call, ok, owner } = await site();
  const copy = () => ok(WorkingCopy, call(`${ENTRY}/autumn/copy`, owner));
  const published = async () =>
    (await call('/content/blog/autumn')).status === 200;

  await ok(
    Schema.Unknown,
    call(ENTRY, owner, 'POST', { slug: 'autumn', data: { title: 'Autumn' } })
  );
  expect(await published()).toBe(false);

  const saved = await ok(
    WorkingCopy,
    call(`${ENTRY}/autumn/copy`, owner, 'PUT', {
      revision: (await copy()).revision,
      data: { title: 'Autumn leaves' },
      publishedAt: null
    })
  );

  expect(saved.data).toMatchObject({ title: 'Autumn leaves' });

  await ok(
    Schema.Unknown,
    call(`${ENTRY}/autumn/publish`, owner, 'POST', { revision: saved.revision })
  );
  expect(await ok(PublicEntry, call('/content/blog/autumn'))).toMatchObject({
    slug: 'autumn',
    data: { title: 'Autumn leaves' }
  });

  const step = async (action: string) => {
    const now = await copy();

    return call(`${ENTRY}/autumn/${action}`, owner, 'POST', {
      revision: now.revision,
      sha: now.currentSha ?? ''
    });
  };

  await ok(Schema.Unknown, step('unpublish'));
  expect(await published()).toBe(false);
  await ok(Schema.Unknown, step('republish'));
  expect(await published()).toBe(true);
  await ok(Schema.Unknown, step('trash'));
  expect(await published()).toBe(false);

  const trash = await ok(TrashPage, call('/admin/trash', owner));

  expect(trash.items.map(each => each.slug)).toEqual(['autumn']);
  await ok(
    Schema.Unknown,
    call(`${ENTRY}/autumn/restore`, owner, 'POST', {
      revision: trash.items[0]?.revision ?? 0
    })
  );
  // A restored entry comes back as a draft, to be published again.
  expect(await published()).toBe(false);
  expect((await copy()).slug).toBe('autumn');
  expect((await ok(TrashPage, call('/admin/trash', owner))).items).toEqual([]);

  const discarded = await copy();

  await ok(
    Schema.Unknown,
    call(`${ENTRY}/autumn/copy`, owner, 'DELETE', {
      revision: discarded.revision
    })
  );
  expect((await copy()).dirty).toBe(false);
});

it('reads files, their versions, and the site settings', async () => {
  const { call, ok, owner } = await site();
  const files = await ok(
    Schema.Array(ContentFile),
    call('/admin/files', owner)
  );

  expect(files.map(file => file.path)).toEqual([
    'blog/config.ts',
    'blog/hello.md'
  ]);

  const hello = await ok(
    FileText,
    call('/admin/files/read?path=blog/hello.md', owner)
  );

  expect(hello.sha).toBe(files[1]?.sha);
  expect(
    (await call('/admin/files/read?path=blog/gone.md', owner)).status
  ).toBe(404);

  const versions = await ok(
    Schema.Array(FileRevision),
    call('/admin/files/revisions?path=blog/hello.md', owner)
  );

  expect(versions.map(version => version.sha)).toEqual([hello.sha]);
  expect(
    await ok(
      FileText,
      call(`/admin/files/revision?path=blog/hello.md&sha=${hello.sha}`, owner)
    )
  ).toEqual(hello);
  expect(
    (await call('/admin/files/revision?path=blog/hello.md&sha=fff', owner))
      .status
  ).toBe(404);

  const before = await ok(SiteDocument, call('/admin/site', owner));
  const after = await ok(
    SiteDocument,
    call('/admin/site', owner, 'PUT', {
      baseSha: before.sha,
      name: 'Hill Notes',
      url: null,
      screens: {}
    })
  );

  expect(after.settings.name).toBe('Hill Notes');
  expect((await ok(SiteDocument, call('/admin/site', owner))).sha).toBe(
    after.sha
  );
});

it('makes and revokes tokens and invitations, and changes a password', async () => {
  const { call, ok, owner } = await site();
  const made = await ok(
    CreatedToken,
    call('/tokens', owner, 'POST', { name: 'CI' })
  );

  expect(await ok(Schema.Array(ApiToken), call('/tokens', owner))).toEqual([
    made.token
  ]);
  expect((await call(`/tokens/${made.token.id}`, owner, 'DELETE')).status).toBe(
    204
  );
  expect(await ok(Schema.Array(ApiToken), call('/tokens', owner))).toEqual([]);

  await call('/invitations', owner, 'POST', {
    email: 'ann@venda.test',
    role: 'editor'
  });

  const [invited] = await ok(
    Schema.Array(Invitation),
    call('/invitations', owner)
  );

  expect(invited?.email).toBe('ann@venda.test');
  await call(`/invitations/${invited?.id ?? ''}`, owner, 'DELETE');
  expect(
    await ok(Schema.Array(Invitation), call('/invitations', owner))
  ).toEqual([]);

  expect(
    (
      await call('/auth/password', owner, 'POST', {
        current: OWNER.password,
        next: 'a new long password'
      })
    ).status
  ).toBeLessThan(300);
});

it('refuses every admin route without a session', async () => {
  const { call } = await site();

  for (const [method, path] of [
    ['GET', '/admin/files'],
    ['GET', '/admin/files/read?path=blog/hello.md'],
    ['GET', '/admin/site'],
    ['GET', '/admin/trash'],
    ['GET', '/tokens'],
    ['GET', '/invitations'],
    ['GET', '/users'],
    ['POST', `${ENTRY}/hello/publish`]
  ])
    expect((await call(path ?? '', '', method)).status).toBe(401);
});
