// Records the clips the tour is cut from, into public/clips, from a fresh
// `pnpm try --fresh` (it writes a post and uploads files, so run it once per reset).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ADMIN, click, hover, open, record, type } from './browser.mjs';

const OUT = fileURLToPath(new URL('../public/clips', import.meta.url));
const IMAGES = ['alpine-meadow', 'field-notebook', 'coastal-path'].map(name =>
  fileURLToPath(new URL(`../capture/${name}.jpg`, import.meta.url))
);
const { browser, page } = await open();
const nav = name =>
  page.getByRole('navigation').getByRole('link', { name, exact: true }).first();
const rest = ms => page.waitForTimeout(ms);

async function media() {
  await page.goto(`${ADMIN}media`);
  await rest(800);
  return record(page, OUT, 'media', async () => {
    const chooser = page.waitForEvent('filechooser');

    await click(page, page.getByRole('button', { name: 'Upload' }));
    await (await chooser).setFiles(IMAGES);
    await page.getByText('alpine-meadow.jpg').waitFor();
    await rest(1200);
    await click(page, page.getByText('field-notebook.jpg'));
    await rest(2200);
  });
}

async function collections() {
  await page.goto(`${ADMIN}content`);
  await rest(800);
  return record(page, OUT, 'collections', async () => {
    for (const name of ['Authors', 'Home', 'Pages', 'Releases']) {
      await hover(
        page,
        page
          .getByRole('main')
          .getByRole('link', { name: new RegExp(`^${name}`) })
      );
      await rest(250);
    }

    await click(
      page,
      page.getByRole('main').getByRole('link', { name: /^Journal/ })
    );
    await rest(1500);
  });
}

async function writer() {
  return record(page, OUT, 'writer', async () => {
    await click(page, page.getByRole('button', { name: 'New post' }));
    await type(page.getByLabel('Title'), 'Morning in the high meadow', 55);
    await click(page, page.getByRole('button', { name: 'Create' }));
    await page.locator('.ProseMirror').waitFor();
    await rest(700);
    const body = page.locator('.ProseMirror');

    await click(page, body);
    await type(
      body,
      'Fog sat in the valley until nine, then lifted all at once. '
    );
    await page.keyboard.press('ControlOrMeta+B');
    await type(body, 'Bellflowers');
    await page.keyboard.press('ControlOrMeta+B');
    await type(body, ' everywhere.');
    await page.keyboard.press('Enter');
    await type(body, '/call');
    await rest(500);
    await page.keyboard.press('Enter');
    await type(body, 'Bring a jacket: it is 4°C before sunrise.');
    await rest(500);
    await click(page, page.getByRole('button', { name: 'Add feature image' }));
    await click(page, page.getByRole('button', { name: 'Media' }));
    await rest(500);
    await click(page, page.getByRole('dialog').getByText('alpine-meadow.jpg'));
    await rest(1800);
  });
}

async function schedule() {
  await page.evaluate(() => scrollTo({ top: 0 }));
  await rest(600);
  return record(page, OUT, 'schedule', async () => {
    await click(page, page.locator('[data-segment="month"]').first());
    await page.keyboard.type('12202026', { delay: 110 });
    await page.keyboard.type('0900', { delay: 110 });
    await rest(600);
    await click(page, page.getByRole('button', { name: 'Schedule' }));
    await rest(2500);
  });
}

async function views() {
  await page.goto(`${ADMIN}content/journal`);
  await rest(800);
  return record(page, OUT, 'views', async () => {
    for (const name of ['Releases', 'Authors', 'Home']) {
      await click(page, nav(name));
      await rest(1600);
    }
  });
}

async function search() {
  await click(page, nav('Search'));
  await rest(800);
  return record(page, OUT, 'search', async () => {
    const box = page.getByRole('main').getByPlaceholder('Search entries');

    await click(page, box);
    await type(box, 'meadow', 110);
    await rest(1800);
  });
}

// Each clip's length in seconds, which the tour reads to time its scenes.
const seconds = {};

for (const scene of [media, collections, writer, schedule, views, search]) {
  seconds[scene.name] = Math.round((await scene()) * 1000) / 1000;
  console.log(`recorded ${scene.name}: ${seconds[scene.name]}s`);
}

await browser.close();
writeFileSync(
  fileURLToPath(new URL('../src/clips.json', import.meta.url)),
  `${JSON.stringify(seconds, null, 2)}\n`
);
