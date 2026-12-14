// The core's ImageTransformer over Cloudflare's Images binding. A failure
// (an image it cannot read, the month's free transformations used up) gives
// none, so the original is served.
import type { ImageTools, ImageVariant } from '@venda/core/media';
import { Effect, Option, Predicate } from 'effect';

const streamOf = (bytes: Uint8Array) =>
  new Blob([new Uint8Array(bytes)]).stream();

function sidesOf(variant: ImageVariant): ImageTransform {
  const transform: ImageTransform = {};

  if (variant.width !== null) transform.width = variant.width;

  if (variant.height !== null) transform.height = variant.height;

  return transform;
}

/** Both sides crop, around the focal point when there is one (variants.ts gives one only then); one side scales, never up. */
function transformOf(variant: ImageVariant): ImageTransform {
  const transform = sidesOf(variant);
  const crop = [variant.width, variant.height].every(side => side !== null);

  transform.fit = crop ? 'cover' : 'scale-down';

  if (variant.focus)
    transform.gravity = { ...variant.focus, mode: 'remainder' };

  return transform;
}

export const cloudflareImages = (binding: ImagesBinding): ImageTools => ({
  transform: (bytes, variant) =>
    Effect.option(
      Effect.tryPromise(async () => {
        const result = await binding
          .input(streamOf(bytes))
          .transform(transformOf(variant))
          .output({
            format: `image/${variant.format}`,
            quality: variant.quality
          });

        return new Uint8Array(await new Response(result.image()).arrayBuffer());
      })
    ),
  size: bytes =>
    Effect.tryPromise(() => binding.info(streamOf(bytes))).pipe(
      Effect.map(info =>
        Predicate.hasProperty(info, 'width') &&
        Predicate.hasProperty(info, 'height')
          ? Option.some({ width: info.width, height: info.height })
          : Option.none()
      ),
      Effect.orElseSucceed(() => Option.none())
    )
});
