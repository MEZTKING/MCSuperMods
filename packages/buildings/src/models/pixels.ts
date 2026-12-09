/**
 * Pictures as the voxeliser wants them (ADR 0145 A7). The app's main process decodes a picture to
 * BGRA with the alpha multiplied in; a colour is only a colour again once that is undone.
 */
import type { ModelTexture } from './types';

/**
 * Turns decoded BGRA pixels with premultiplied alpha into RGBA with the alpha divided out.
 *
 * @param bgra - Four bytes a pixel: blue, green, red, alpha, colours multiplied by alpha.
 * @param width - The picture's width in pixels.
 * @param height - Its height.
 * @returns The texture, in a new array. A pixel with no alpha has no colour (black).
 */
export function textureFromPremultipliedBgra(
  bgra: ArrayLike<number>,
  width: number,
  height: number,
): ModelTexture & { pixels: Uint8Array } {
  const count = Math.max(0, Math.min(Math.floor(bgra.length / 4), Math.floor(width * height)));
  const pixels = new Uint8Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const at = i * 4;
    const alpha = bgra[at + 3] as number;
    if (alpha === 0) continue;
    if (alpha === 255) {
      pixels[at] = bgra[at + 2] as number;
      pixels[at + 1] = bgra[at + 1] as number;
      pixels[at + 2] = bgra[at] as number;
    } else {
      pixels[at] = Math.min(255, Math.round(((bgra[at + 2] as number) * 255) / alpha));
      pixels[at + 1] = Math.min(255, Math.round(((bgra[at + 1] as number) * 255) / alpha));
      pixels[at + 2] = Math.min(255, Math.round(((bgra[at] as number) * 255) / alpha));
    }
    pixels[at + 3] = alpha;
  }
  return { width, height, pixels };
}
