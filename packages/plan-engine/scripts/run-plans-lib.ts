/** Utilitaires Node partagés par les scripts et les tests (décodage via sharp). */
import sharp from "sharp";
import type { RasterImage } from "../src/types";

export async function decodeWithSharp(path: string): Promise<RasterImage> {
  const { data, info } = await sharp(path)
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  };
}
