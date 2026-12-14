import clipSeconds from './clips.json';

/** Where the camera looks, in the recorded page's pixels (1440 x 900), from a second of the clip on. */
export type Shot = readonly [
  second: number,
  zoom: number,
  x: number,
  y: number
];

export interface ClipScene {
  readonly kind: 'clip';
  readonly clip: keyof typeof clipSeconds;
  readonly rate: number;
  readonly title: string;
  readonly line: string;
  readonly shots: readonly Shot[];
}

export interface CardScene {
  readonly kind: 'title' | 'terminal' | 'outro';
  readonly seconds: number;
}

export type Scene = ClipScene | CardScene;

const WHOLE: Shot = [0, 1, 720, 450];

// The order and words of the tour. Each clip was recorded by scripts/capture.mjs.
export const scenes: readonly Scene[] = [
  { kind: 'title', seconds: 3.5 },
  {
    kind: 'clip',
    clip: 'collections',
    rate: 1,
    title: 'Your content, in collections',
    line: 'Posts, pages, records and single pages, each set up in one config file.',
    shots: [
      WHOLE,
      [1.2, 1.15, 620, 300],
      [5.6, 1.15, 620, 300],
      [6.6, 1, 720, 450]
    ]
  },
  {
    kind: 'clip',
    clip: 'writer',
    rate: 1.35,
    title: 'A writer that stays out of the way',
    line: 'Text, cards and blocks, saved as a Markdown file.',
    shots: [
      WHOLE,
      [4, 1, 720, 450],
      [5, 1.42, 560, 300],
      [13, 1.42, 560, 330],
      [14.6, 1, 720, 450]
    ]
  },
  {
    kind: 'clip',
    clip: 'schedule',
    rate: 1,
    title: 'Publish now, or later',
    line: 'Pick a date ahead, and Publish becomes Schedule.',
    shots: [
      WHOLE,
      [0.6, 1.75, 1180, 150],
      [3.4, 1.75, 1180, 150],
      [4.4, 1.75, 1260, 80],
      [7.8, 1.75, 1260, 80]
    ]
  },
  {
    kind: 'clip',
    clip: 'media',
    rate: 1,
    title: 'One media library',
    line: 'Upload once to R2, then use it anywhere.',
    shots: [
      WHOLE,
      [3.2, 1, 720, 450],
      [4.4, 1.25, 1000, 330],
      [8.6, 1.25, 1000, 330]
    ]
  },
  {
    kind: 'clip',
    clip: 'views',
    rate: 1.15,
    title: 'The right screen for each one',
    line: 'A table for releases, records for people, a form for the home page.',
    shots: [WHOLE]
  },
  {
    kind: 'clip',
    clip: 'search',
    rate: 1,
    title: 'Find anything',
    line: 'Search every collection at once.',
    shots: [[0, 1.25, 560, 200]]
  },
  { kind: 'terminal', seconds: 9 },
  { kind: 'outro', seconds: 5 }
];
