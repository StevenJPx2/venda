import { Easing, interpolate } from 'remotion';
import type { Shot } from './scenes';

const ease = Easing.inOut(Easing.cubic);

/** The zoom and the point in the middle of the frame at a second of the clip, eased between shots. */
export function aim(shots: readonly Shot[], second: number) {
  const next = shots.findIndex(([at]) => at > second);
  const last = shots[shots.length - 1];
  const to = next === -1 ? last : shots[next];
  const from = next <= 0 ? (next === 0 ? to : last) : shots[next - 1];

  if (!from || !to) return { zoom: 1, x: 720, y: 450 };

  const progress =
    from === to
      ? 1
      : interpolate(second, [from[0], to[0]], [0, 1], {
          easing: ease,
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp'
        });
  const mix = (a: number, b: number) => a + (b - a) * progress;

  return {
    zoom: mix(from[1], to[1]),
    x: mix(from[2], to[2]),
    y: mix(from[3], to[3])
  };
}

/** Moves the page so the aimed point sits in the middle, without showing past its edges. */
export function framing(
  shot: { zoom: number; x: number; y: number },
  width: number,
  height: number
) {
  const scale = width / 1440;
  const clamp = (value: number, min: number) =>
    Math.min(0, Math.max(min, value));
  const left = clamp(
    width / 2 - shot.x * scale * shot.zoom,
    width * (1 - shot.zoom)
  );
  const top = clamp(
    height / 2 - shot.y * scale * shot.zoom,
    height * (1 - shot.zoom)
  );

  return `translate(${left}px, ${top}px) scale(${shot.zoom})`;
}
