# Venda tour video

A one-minute tour of the admin, made with [Remotion](https://www.remotion.dev) from real screen recordings.

- It plays on the landing page, from the home page's `video` field (an MP4 in Venda's media library).
- Remotion is free for individuals and small companies; check its license before a company uses it.

## Make it again

1. Run `pnpm try --fresh` from the repository root. The capture writes a post and uploads three images, so it needs a fresh site each time.
2. Run `pnpm capture` here. It signs in to the local admin, records six clips into `public/clips`, and writes their lengths to `src/clips.json`.
3. Run `pnpm studio` to watch and adjust the tour, or `pnpm render` to write `out/venda-tour.mp4`.

## Files

- `scripts/capture.mjs`: what each clip does in the admin.
- `scripts/browser.mjs`: drives Chromium with Playwright, draws a pointer, and records with the DevTools screencast at 2x.
- `src/scenes.ts`: the order, the captions, how fast each clip plays, and where the camera looks.
- `src/Clip.tsx`, `src/Cards.tsx`, `src/Terminal.tsx`: the browser window, the title and end cards, and the command-line scene.
- `capture/`: the photos uploaded during the capture (generated, free to use).

## Good to know

- The command-line scene is typed out in `src/Terminal.tsx`, from a real run of `venda pull` and `venda push`.
- `remotion.config.ts` renders with Playwright's Chromium: Remotion's own headless Chrome never finished loading here.
