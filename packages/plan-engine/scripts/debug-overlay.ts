/**
 * Outil de mise au point : superpose les détections sur l'image redressée.
 * Usage : pnpm --filter @reperage/plan-engine debug-overlay <image> [<out.png>]
 */
import { basename, extname, resolve } from "node:path";
import { DRAW_ORDER, elementToSvg } from "@reperage/plan-schema";
import sharp from "sharp";
import { loadOpenCv } from "../src/node";
import { runFullPipeline } from "../src/pipeline";
import { decodeWithSharp } from "./run-plans-lib";

async function main() {
  const input = process.argv[2];
  if (!input) throw new Error("Image manquante");
  const out = process.argv[3] ?? `${basename(input, extname(input))}.overlay.png`;
  const { cv } = await loadOpenCv();
  const img = await decodeWithSharp(resolve(input));
  const res = runFullPipeline(cv, img);
  const { width, height } = res.rectified;
  const symbol = Math.max(10, Math.max(width, height) / 90);
  const body = DRAW_ORDER.flatMap((k) =>
    res.elements.filter((e) => e.kind === k).map((e) => elementToSvg(e, symbol)),
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g opacity="0.75">${body}</g></svg>`;
  await sharp(Buffer.from(res.rectified.data), { raw: { width, height, channels: 4 } })
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toFile(out);
  console.log(
    `${out} (${res.elements.length} éléments, ${res.totalMs} ms, coins conf. ${res.cornerConfidence.toFixed(2)})`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
