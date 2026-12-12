# stevenjohn.co on Venda

Status: **in progress**.

stevenjohn.co's content moves from TypeScript in the Web repository
(`www/app/repos`, `shared/jobs.ts`) into the hosted Venda instance,
app.venda.stevenjohn.co, beside the Venda site's own collections. The site
and the resume read it when they build.

## Collections

- **Jobs** (`jobs`, records): company, short name, role, start and end
  (`YYYY-MM`), stack (technology slugs), the site's headline and summary,
  areas, and the write-up as the body. The resume reads the facts too.
- **Projects** (`projects`, records): name, description, context (open
  source or personal), areas, technologies, links and demos (JSON), archived,
  order, and the write-up as the body.
- **Technologies** (`technologies`, records): name, icon, colour, link. Slugs
  are the ids jobs, projects and skills name.
- **Skills** (`skills`, records): a category and its technologies, in order.
- **Links** (`links`, records): name, icon, address, order.
- **Designs** (`designs`, records): an image from the media library, alt
  text, order.
- **Profile** (`profile`, single): header image, tagline, about me, footer
  tagline.
- `featured` (a number) on jobs and projects orders the work list's start.
- The header image and the 14 designs were uploaded to the media library;
  builds copy them to the site's `/media`.

What stays in code: the work areas and contexts (the site matches them by
identity), GitHub projects (read from GitHub), and the demo recordings in
`public/demos`.

## Venda changes

- Public entries carry `html`: the body as safe HTML, so a site renders it
  without Venda's packages (`@venda/nuxt` is not on npm yet).

## The site and the resume

- `shared/venda.ts` fetches the collections when a build starts (and on
  `nuxt prepare` when nothing was read yet) and writes `.cache/venda/*.json`;
  the repos read those files and fail the build on an entry of the wrong
  shape. Verified: the home page, designs and resume match production.
- A publish shows on the site after its next build: there are no webhooks
  yet (roadmap step 9).
