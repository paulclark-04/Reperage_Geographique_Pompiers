/**
 * Point d'entrée NAVIGATEUR du moteur : client du Web Worker, décodage des
 * fichiers (image, PDF) et OCR. À importer depuis l'application uniquement.
 */
import * as Comlink from "comlink";
import type { PlanEngineApi, RasterImage } from "../types";

/** Client du moteur : mêmes méthodes que PlanEngineApi, plus dispose(). */
export type PlanEngine = PlanEngineApi & { dispose(): void };

/**
 * Crée le moteur dans un Web Worker module. Le bundler (Vite) résout l'URL du
 * worker grâce à la syntaxe `new URL(…, import.meta.url)`.
 */
export function createEngine(): PlanEngine {
  const worker = new Worker(new URL("../worker/engine.worker.ts", import.meta.url), {
    type: "module",
    name: "plan-engine",
  });
  const remote = Comlink.wrap<PlanEngineApi>(worker);
  // Objet simple qui délègue au proxy (ne jamais ajouter de propriété au proxy
  // Comlink : cela déclencherait un postMessage non clonable).
  return {
    init: () => remote.init(),
    detectCorners: (image) => remote.detectCorners(image),
    rectify: (image, corners, maxSide) => remote.rectify(image, corners, maxSide),
    preprocess: (image, options) => remote.preprocess(image, options),
    analyze: (image, options) => remote.analyze(image, options),
    dispose: () => worker.terminate(),
  };
}

// ---------------------------------------------------------------------------
// Décodage des fichiers
// ---------------------------------------------------------------------------

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];

export function isPdf(file: Blob & { name?: string }): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name ?? "");
}

function canvasToRaster(canvas: HTMLCanvasElement | OffscreenCanvas): RasterImage {
  const ctx = canvas.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: data.width, height: data.height, data: data.data };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Décode une image (JPG, PNG, WebP ; HEIC seulement si le navigateur le gère,
 * c.-à-d. Safari) en RasterImage, réduite si son plus grand côté > maxSide.
 */
export async function decodeImage(blob: Blob, maxSide = 3000): Promise<RasterImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      blob.type.includes("hei")
        ? "Format HEIC non pris en charge par ce navigateur : exportez la photo en JPEG."
        : "Image illisible ou format non pris en charge.",
    );
  }
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * k);
  const h = Math.round(bitmap.height * k);
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvasToRaster(canvas);
}

/** RasterImage → Blob (PNG/JPEG) pour le stockage ou l'affichage. */
export async function rasterToBlob(
  img: RasterImage,
  type = "image/jpeg",
  quality = 0.9,
): Promise<Blob> {
  const canvas = makeCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  if (canvas instanceof OffscreenCanvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Encodage impossible"))),
      type,
      quality,
    ),
  );
}

// ---------------------------------------------------------------------------
// PDF (pdf.js, chargé à la demande)
// ---------------------------------------------------------------------------

let pdfWorkerSrc: string | null = null;

/**
 * URL du worker pdf.js, fournie par l'application (avec Vite :
 * `import url from "pdfjs-dist/build/pdf.worker.min.mjs?url"`).
 */
export function setPdfWorkerSrc(url: string): void {
  pdfWorkerSrc = url;
}

async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfWorkerSrc) throw new Error("setPdfWorkerSrc() doit être appelé avant d'importer un PDF");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
  return pdfjs;
}

export async function getPdfPageCount(file: Blob): Promise<number> {
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const n = doc.numPages;
  await doc.destroy();
  return n;
}

/** Rasterise une page de PDF (1-indexée) à ~maxSide px. */
export async function renderPdfPage(
  file: Blob,
  pageNumber: number,
  maxSide = 2400,
): Promise<RasterImage> {
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const page = await doc.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    return canvasToRaster(canvas);
  } finally {
    await doc.destroy();
  }
}

// ---------------------------------------------------------------------------
// OCR
// ---------------------------------------------------------------------------

export { OcrEngine, type OcrConfig } from "../ocr/tesseract";

/** Prépare un canvas (agrandi ×upscale) pour l'OCR des petits textes. */
export function rasterToCanvas(img: RasterImage, upscale = 1): HTMLCanvasElement {
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src
    .getContext("2d")!
    .putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  if (upscale === 1) return src;
  const dst = document.createElement("canvas");
  dst.width = Math.round(img.width * upscale);
  dst.height = Math.round(img.height * upscale);
  const ctx = dst.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, dst.width, dst.height);
  return dst;
}
