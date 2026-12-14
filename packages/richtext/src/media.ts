// Responsive images from Venda's media library: its addresses take `?w=`,
// and the server snaps it to a fixed set of widths (IMAGE_SIZES).

/** A file's address in a Venda media library, with no query yet. */
const VENDA_MEDIA = /\/api\/media\/[\w-]+\/[^/?#]+$/;

/** The widths a srcset offers: a phone, a laptop and a large screen. */
export const RESPONSIVE_WIDTHS: ReadonlyArray<number> = [640, 1080, 1920];

/** A srcset for a Venda image address; undefined for other addresses and SVGs. */
export function mediaSrcset(
  src: string,
  widths: ReadonlyArray<number> = RESPONSIVE_WIDTHS
): string | undefined {
  if (!VENDA_MEDIA.test(src) || /\.svg$/i.test(src)) return undefined;

  return widths.map(width => `${src}?w=${width} ${width}w`).join(', ');
}
