# @venda/nuxt

Read published content from a [Venda](https://github.com/StevenJPx2/venda) CMS in any Nuxt 4 site. SSR-safe composables, typed entries, and a component for rich-text bodies.

## Setup

```sh
pnpm add @venda/nuxt
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@venda/nuxt'],
  venda: { apiBase: 'https://api.venda.stevenjohn.co/api' },
});
```

Override the URL per environment with `NUXT_PUBLIC_VENDA_API_BASE`.

## Usage

Everything below is auto-imported.

```vue
<script setup lang="ts">
interface Post { title?: string; excerpt?: string; body?: string }

// Published entries, newest first. `data` defaults to [].
const { data: posts } = await useVendaCollection<Post>('blog', { limit: 3 });

// Sort by a field inside `data`; entries missing it sort last.
const { data: features } = await useVendaCollection('features', { sortBy: 'order' });
</script>

<template>
  <NuxtLink v-for="post in posts" :key="post.slug" :to="`/blog/${post.slug}`">
    {{ post.data.title }}
  </NuxtLink>
</template>
```

A single entry resolves to `null` when it doesn't exist or is still a draft, so pages can return a real 404:

```vue
<script setup lang="ts">
const slug = String(useRoute().params.slug);
const { data: post, error } = await useVendaEntry<{ title?: string; body?: string }>('blog', slug);

if (error.value) throw createError({ statusCode: 502, fatal: true });
if (!post.value) throw createError({ statusCode: 404, statusMessage: 'Post not found', fatal: true });
</script>

<template>
  <h1>{{ post?.data.title }}</h1>
  <VendaContent as="article" :content="post?.data.body" class="prose" />
</template>
```

`<VendaContent>` renders a rich-text field, server-side included. Rich text is a structured document; the component renders it with Venda's safe renderer, which emits only known tags, escaped text and http(s)/mailto/tel/relative URLs. It adds a `venda-content` class for styling and renders nothing when the field is empty.

### Paging a long list

- `GET /api/content/:collection` returns at most 100 entries when asked for no `limit`, and at most 500 with one (`?limit=20`).
- The next page asks with `?cursor=<publishedAt>|<slug>`, built from the last entry received (an empty date for an undated entry): entries after it, newest first.
- `useVendaCollection('blog', { limit: 20, cursor })` sends both to the API. With `sortBy`, the composable reads up to 500 entries, sorts them here, and then keeps `limit`.

For fetching outside components (plugins, custom `useAsyncData`), use the underlying client:

```ts
const venda = useVenda();
const entries = await venda.list('blog');
const entry = await venda.get('blog', 'hello-venda'); // rejects with a 404 error if missing
```

### Images

Venda's media addresses take `?w=` (and `h`, `format`, `q`) and give a resized copy, when the install has Cloudflare's Images binding; without it they give the original.

- `<VendaImage :src alt sizes?>` renders an `<img>` with a `srcset` of 640, 1080 and 1920 wide copies. Other addresses render as a plain `<img>`.
- `mediaSrcset(src, widths?)` gives that `srcset` text, for your own markup.
- `<VendaContent>` gives images in rich text the same `srcset`.

```vue
<VendaImage :src="post.data.cover" :alt="post.data.title" sizes="(min-width: 64rem) 50vw, 100vw" />
```

### Taxonomies and pages

- A taxonomy is a collection of terms (`kind: 'taxonomy'`); a `parent` relation nests them.
- `useVendaCollection('journal', { where: { topics: 'design' } })` lists entries with that term, or a term inside it.
- Each entry has `path`, its page on the site from the collection's `path` (like `/journal/:slug`), with the locale first for a translation.

### Site settings and redirects

- `useVendaSite()` reads site.ts: `name`, `url`, `description`, `logo`, `social`, `locales` and `theme` (`accent`, `mode`).
- It also sets `--venda-accent` on the page and `data-venda-mode` on `<html>`, so the site's CSS can follow them.
- With `venda: { redirects: true }`, page requests whose path is in Settings → Redirects are sent on (301 unless the redirect says). The list is read at most once a minute.
- Without Nuxt: `GET /api/redirects` lists them, and `GET /api/redirects/match?path=/old` gives the one for a path, or 404.

### Comments

- A collection takes comments with `comments: true` in its model (or the Comments switch in its settings).
- `useVendaComments(collection, slug)` gives `comments` (the entry's approved ones, as `useAsyncData` does) and `post({ name, email, body })`.
- A new comment waits in the admin's Comments page until an administrator or editor approves it.
- Leave a hidden `website` field in your form and send it along: bots fill it in, and their comments are dropped.
- An address may post 5 comments in 10 minutes.

### SEO

- An `seo` field (`seo: { type: 'seo' }`) keeps a title, description, image, canonical address and noindex; its input in the admin shows a search result preview.
- `useVendaSeo(entry)` sets the title, description, Open Graph tags, robots and the canonical link (the entry's page on this site unless the field names another).
- With `venda: { sitemap: true }`, the site serves `/sitemap.xml` and `/robots.txt` from the API. The sitemap lists published pages of collections with a `path`, translations as alternates, and leaves out noindex entries; it needs the site's address in Settings → General.

### Blocks

- A `blocks` field is a list of blocks, each `{ type, ...fields }`. Its types come from config.ts; the model editor adds standard ones (hero, text, image, gallery, call to action, quote).
- A `section` block names an entry of a `sections` collection (`sections/footer-cta`); the API puts that section's blocks in its place.
- An `entries` block is a widget: the API fills `items` with the collection's latest published entries (`count`, 5 by default, and `where`).
- `<VendaBlocks :blocks="entry.data.content" :components="{ hero: HeroBlock, entries: LatestList }" />` renders each block in its component as the `block` prop.

### Menus

- A `menu` field is a list of `VendaMenuItem`: `label`, `to`, `href` and maybe `children` (three levels at most).
- `href` is the linked entry's page (in the asked locale) or the address as written; links to entries without a page are left out.

### Related entries

A `relation` field keeps slugs. Ask for the entries themselves with `expand`; they arrive in `related`, by field, in the field's order. Unpublished ones are left out.

```ts
const { data: post } = await useVendaEntry('blog', slug, { expand: ['authors'] });
// post.value.data.authors: ['ann-lee']; post.value.related.authors: [{ slug: 'ann-lee', data: { name: 'Ann Lee' }, ... }]

const posts = await useVenda().references('authors', 'ann-lee'); // published entries that name Ann, with the field that does
```

### Languages

When `site.ts` lists `locales` (the first is the default), a translation of `hello` into French is the entry `hello.fr`. Ask for a language with `locale`: each entry comes as its published translation where it has one, with `locale` saying which language came. Lists never show translations as entries of their own.

```ts
const { data: posts } = await useVendaCollection('blog', { locale: 'fr', expand: ['authors'] });
// posts.value[0].locale: 'fr' (translated) or 'en' (the default, where no translation is published)
```

### Editing from the page

Wrap what a field shows in `<VendaEdit>` on the page a preview link opens:

```vue
<script setup lang="ts">
const route = useRoute();
const { data: post } = await useVendaPreview(() => route.query.token);
</script>

<template>
  <article v-if="post">
    <VendaEdit :collection="post.collection" :slug="post.slug" field="title" as="h1">
      {{ post.data.title }}
    </VendaEdit>
  </article>
</template>
```

- Once `useVendaPreview` has shown an entry, each `<VendaEdit>` gets a dashed outline.
- Clicking one opens the admin at that entry, with that field in view and focused.
- Without a preview, `<VendaEdit>` renders its content in `as` (a `div` by default), and nothing more.
- The admin is `/admin` beside the API. Set `venda.adminUrl` (or `NUXT_PUBLIC_VENDA_ADMIN_URL`) when it lives elsewhere.

## API

| Export | Returns |
| --- | --- |
| `useVendaCollection<T>(collection, { sortBy?, order?, limit?, cursor?, expand?, locale? })` | `useAsyncData` result with `VendaEntry<T>[]` |
| `useVendaEntry<T>(collection, slug, { expand?, locale? })` | `useAsyncData` result with `VendaEntry<T> \| null` |
| `useVendaPreview<T>(token)` | The entry's latest saved edits for a preview link's token, or `null` |
| `useVenda()` | `{ list, get, references, preview }` promise-based fetchers |
| `<VendaContent :content as?>` | Rendered rich-text document |
| `<VendaImage :src alt? sizes? widths?>`, `mediaSrcset(src, widths?)` | Responsive images from the media library |
| `<VendaEdit :collection :slug :field as?>` | A field marked for editing while a preview is shown |
| `VendaEntry<T>`, `VendaReference<T>`, `VendaCollectionOptions<T>`, `VendaListOptions`, `VendaEntryOptions`, `RichTextDoc` | Types, importable from `@venda/nuxt` |

`collection` and `slug` accept refs or getters, so a changing route param refetches automatically.

## Development

```sh
pnpm --filter @venda/nuxt build      # prepare + build to dist/
pnpm --filter @venda/nuxt test       # unit + SSR rendering tests
pnpm --filter @venda/nuxt typecheck
```

The Venda landing site (`apps/landing`) consumes this module from the workspace and serves as its integration test.
