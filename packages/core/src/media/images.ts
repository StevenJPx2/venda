// Resizing and converting images: Cloudflare's Images binding on Workers, a
// stand-in in the simulation, and nothing elsewhere. Without it, or when it
// fails, the original is served and sizes are unknown.
import type { ImageFormat } from '@venda/contract';
import { Context, Effect, Option } from 'effect';

/** One version of an image: null sides keep the image's proportions. */
export interface ImageVariant {
  readonly width: number | null;
  readonly height: number | null;
  readonly format: ImageFormat;
  readonly quality: number;
  /** Kept in view when both sides crop the image; null for the middle. */
  readonly focus: { readonly x: number; readonly y: number } | null;
}

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

export interface ImageTools {
  readonly transform: (
    bytes: Uint8Array,
    variant: ImageVariant
  ) => Effect.Effect<Option.Option<Uint8Array>>;
  readonly size: (bytes: Uint8Array) => Effect.Effect<Option.Option<ImageSize>>;
}

export class ImageTransformer extends Context.Service<
  ImageTransformer,
  ImageTools
>()('venda/ImageTransformer') {}

export const noImageTools: ImageTools = {
  transform: () => Effect.succeed(Option.none()),
  size: () => Effect.succeed(Option.none())
};

/** Types the transformer reads; SVGs and other files are served as they are. */
export const TRANSFORMABLE = /^image\/(png|jpeg|gif|webp|avif)$/;
