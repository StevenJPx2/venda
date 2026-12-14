import { loadFont } from '@remotion/google-fonts/Inter';

export const { fontFamily } = loadFont('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin']
});

export const colors = {
  ink: '#f5f5ff',
  muted: 'rgba(235, 236, 255, 0.7)',
  // The landing site's indigo, which the tour plays on.
  accent: '#6366f1',
  glow: 'rgba(99, 102, 241, 0.5)',
  caption: 'rgba(13, 12, 38, 0.88)',
  backdrop:
    'radial-gradient(120% 120% at 20% 0%, #3a3590 0%, #16143f 45%, #08071a 100%)'
};

export const mono = '"SF Mono", Menlo, Consolas, monospace';
