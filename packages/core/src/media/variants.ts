// `?w=&h=&format=&q=` on a file's address: one version of an image, made
// once and kept beside the original under `<id>:<version>-<spec>`. Sizes snap
// to IMAGE_SIZES, so an image has a bounded number of versions.
import {
  IMAGE_FORMATS,
  IMAGE_QUALITIES,
  IMAGE_SIZES,
  type ImageFormat
} from '@venda/contract';
import { Effect, Option } from 'effect';
import { ImageTransformer, type ImageVariant } from './images';
import { MediaStore } from './store';

/** The first of `steps` at least `value`, the last when it is larger; null without a number. */
function snap(value: string | null, steps: ReadonlyArray<number>) {
  const wanted = Number(value ?? '');

  if (value === null || !Number.isFinite(wanted) || wanted <= 0) return null;

  return steps.find(step => step >= wanted) ?? steps.at(-1) ?? null;
}

const formatOf = (value: string | null): ImageFormat | null =>
  IMAGE_FORMATS.find(format => format === value) ?? null;

/** The version a query asks for; none when it asks for no change. */
export function variantOf(
  query: URLSearchParams,
  focus: ImageVariant['focus']
): ImageVariant | undefined {
  const width = snap(query.get('w'), IMAGE_SIZES);
  const height = snap(query.get('h'), IMAGE_SIZES);
  const format = formatOf(query.get('format'));

  if (width === null && height === null && format === null) return undefined;

  return {
    width,
    height,
    format: format ?? 'webp',
    quality: snap(query.get('q'), IMAGE_QUALITIES) ?? 75,
    focus: width !== null && height !== null ? focus : null
  };
}

export const specOf = (variant: ImageVariant) =>
  [
    `${variant.width ?? 0}x${variant.height ?? 0}`,
    `q${variant.quality}`,
    variant.focus ? `f${variant.focus.x}_${variant.focus.y}` : 'f',
    variant.format
  ].join('-');

/** The version's bytes: kept from before, or made now and kept; none when it cannot be made. */
export const variantBytes = (
  file: { readonly id: string; readonly version: number },
  original: Uint8Array,
  variant: ImageVariant
) =>
  Effect.gen(function* () {
    const store = yield* MediaStore;
    const key = `${file.id}:${file.version}-${specOf(variant)}`;
    const kept = yield* store.get(key);

    if (Option.isSome(kept)) return kept;

    const made = yield* (yield* ImageTransformer).transform(original, variant);

    if (Option.isSome(made)) yield* store.put(key, made.value);

    return made;
  });
