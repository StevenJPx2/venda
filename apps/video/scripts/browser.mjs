// Drives the local admin (`pnpm try`) in Chromium and records it with the
// DevTools screencast: sharp 2x frames, turned into a 30 fps MP4 by ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

export const ADMIN = process.env.VENDA_ADMIN ?? 'http://localhost:8805/admin/';
const VIEWPORT = { width: 1440, height: 900 };

// A visible pointer: Chromium's own cursor never reaches the screencast.
const POINTER = () => {
  addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');

    dot.id = 'demo-pointer';
    dot.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 3l14 8-6.5 1.5L9 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(dot.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      zIndex: '2147483647',
      pointerEvents: 'none',
      transform: 'translate(-200px,-200px)',
      transition: 'scale .12s',
      transformOrigin: '5px 3px'
    });
    document.body.append(dot);
    addEventListener(
      'mousemove',
      e => {
        dot.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)`;
      },
      true
    );
    addEventListener('mousedown', () => (dot.style.scale = '0.82'), true);
    addEventListener('mouseup', () => (dot.style.scale = '1'), true);
  });
};

export async function open() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2
  });

  await context.addInitScript(POINTER);
  const page = await context.newPage();

  await page.goto(ADMIN);
  await page.getByLabel('Email').fill('owner@venda.local');
  await page.getByLabel('Password').fill('try-venda-owner');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/content/);
  await page.mouse.move(720, 450);

  return { browser, page };
}

/** Moves the pointer to the middle of a locator the way a hand would, then clicks. */
export async function click(page, locator, { pause = 250 } = {}) {
  await hover(page, locator);
  await page.waitForTimeout(pause);
  await locator.click();
}

export async function hover(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();

  if (!box) throw new Error(`Nothing to point at: ${locator}`);

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 28
  });
}

export const type = (locator, text, delay = 45) =>
  locator.pressSequentially(text, { delay });

/** Records what the page shows while `act` runs, into <out>/<name>.mp4. Returns its length in seconds. */
export async function record(page, out, name, act) {
  const dir = join(out, `.${name}`);

  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const cdp = await page.context().newCDPSession(page);
  const frames = [];

  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `f${String(frames.length).padStart(5, '0')}.jpg`;

    writeFileSync(join(dir, file), Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 92,
    maxWidth: 2880,
    maxHeight: 1800
  });
  await page.waitForTimeout(400);
  await act();
  await page.waitForTimeout(600);
  const end = Date.now() / 1000;

  await cdp.send('Page.stopScreencast');
  await cdp.detach();

  const list = frames.map((frame, i) => {
    const next = frames[i + 1]?.at ?? end;

    return `file '${frame.file}'\nduration ${Math.max(next - frame.at, 0.001).toFixed(4)}`;
  });

  writeFileSync(
    join(dir, 'frames.txt'),
    `${list.join('\n')}\nfile '${frames.at(-1).file}'\n`
  );
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    join(dir, 'frames.txt'),
    '-vf',
    'fps=30,scale=2880:1800:flags=lanczos',
    '-c:v',
    'libx264',
    '-crf',
    '14',
    '-preset',
    'slow',
    '-pix_fmt',
    'yuv420p',
    join(out, `${name}.mp4`)
  ]);
  rmSync(dir, { recursive: true, force: true });

  return end - frames[0].at;
}
