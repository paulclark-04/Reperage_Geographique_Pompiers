/**
 * Prétraitements indépendants, chacun activable. Ordre fixe : balance des
 * blancs → reflets → CLAHE → débruitage → netteté → recadrage → masques.
 */
import type { Point } from "@reperage/plan-schema";
import { matFromRaster, rasterFromMat, withMats, type CV, type Mat } from "../cv/opencv";
import { StepTimer } from "../timing";
import type { PreprocessOptions, PreprocessResult, RasterImage } from "../types";

export function preprocess(cv: CV, input: RasterImage, opts: PreprocessOptions): PreprocessResult {
  const timer = new StepTimer();
  let offset: Point = [0, 0];
  const img = opts.whiteBalance.enabled
    ? timer.measure("whiteBalance", () => whiteBalance(input))
    : input;
  const image = withMats((t) => {
    const rgba = t(matFromRaster(cv, img));
    let rgb: Mat = t(new cv.Mat());
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);

    if (opts.glare.enabled)
      rgb = timer.measure("glare", () => t(attenuateGlare(cv, rgb, opts.glare.threshold)));
    if (opts.clahe.enabled)
      timer.measure("clahe", () => applyClahe(cv, rgb, opts.clahe.clipLimit, opts.clahe.tileGrid));
    if (opts.denoise.enabled)
      rgb = timer.measure("denoise", () => t(denoise(cv, rgb, opts.denoise.strength)));
    if (opts.sharpen.enabled) timer.measure("sharpen", () => sharpen(cv, rgb, opts.sharpen.amount));
    if (opts.masks.length > 0) timer.measure("masks", () => paintMasks(cv, rgb, opts.masks));
    if (opts.crop.enabled && opts.crop.rect) {
      const [x, y, w, h] = clampRect(opts.crop.rect, rgb.cols, rgb.rows);
      offset = [x, y];
      rgb = timer.measure("crop", () => t(rgb.roi(new cv.Rect(x, y, w, h)).clone()));
    }
    return rasterFromMat(cv, rgb);
  });
  return { image, offset, timings: timer.timings };
}

function clampRect(
  [x, y, w, h]: [number, number, number, number],
  W: number,
  H: number,
): [number, number, number, number] {
  const x0 = Math.max(0, Math.min(W - 1, Math.round(x)));
  const y0 = Math.max(0, Math.min(H - 1, Math.round(y)));
  return [
    x0,
    y0,
    Math.max(1, Math.min(W - x0, Math.round(w))),
    Math.max(1, Math.min(H - y0, Math.round(h))),
  ];
}

/**
 * Reflets (plexiglas) : zones très claires et peu saturées, de taille
 * moyenne (le papier blanc, très étendu, est exclu), reconstruites par inpainting.
 */
function attenuateGlare(cv: CV, rgb: Mat, threshold: number): Mat {
  return withMats((t) => {
    const hsv = t(new cv.Mat());
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    const mask = t(new cv.Mat());
    const lo = t(new cv.Mat(rgb.rows, rgb.cols, cv.CV_8UC3, new cv.Scalar(0, 0, threshold)));
    const hi = t(new cv.Mat(rgb.rows, rgb.cols, cv.CV_8UC3, new cv.Scalar(180, 40, 255)));
    cv.inRange(hsv, lo, hi, mask);
    // Exclure les composantes géantes (fond papier) et minuscules (bruit).
    const labels = t(new cv.Mat());
    const stats = t(new cv.Mat());
    const centroids = t(new cv.Mat());
    const n = cv.connectedComponentsWithStats(mask, labels, stats, centroids, 8, cv.CV_32S);
    const total = rgb.rows * rgb.cols;
    const keep = new Uint8Array(n);
    for (let i = 1; i < n; i++) {
      const area = stats.intAt(i, cv.CC_STAT_AREA);
      keep[i] = area > 30 && area < total * 0.08 ? 1 : 0;
    }
    const lab = labels.data32S as Int32Array;
    const m = mask.data as Uint8Array;
    for (let p = 0; p < lab.length; p++) m[p] = keep[lab[p]!] ? 255 : 0;
    const kernel = t(cv.Mat.ones(5, 5, cv.CV_8U));
    cv.dilate(mask, mask, kernel);
    const out = new cv.Mat();
    cv.inpaint(rgb, mask, out, 5, cv.INPAINT_TELEA);
    return out;
  });
}

/** CLAHE sur la luminance (espace Lab), en place. */
function applyClahe(cv: CV, rgb: Mat, clipLimit: number, tileGrid: number): void {
  withMats((t) => {
    const lab = t(new cv.Mat());
    cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab);
    const channels = t(new cv.MatVector());
    cv.split(lab, channels);
    const l = t(channels.get(0));
    const clahe = new cv.CLAHE(clipLimit, new cv.Size(tileGrid, tileGrid));
    clahe.apply(l, l);
    clahe.delete();
    channels.set(0, l);
    cv.merge(channels, lab);
    cv.cvtColor(lab, rgb, cv.COLOR_Lab2RGB);
  });
}

function denoise(cv: CV, rgb: Mat, strength: number): Mat {
  const out = new cv.Mat();
  const s = Math.max(1, strength) * 10;
  cv.bilateralFilter(rgb, out, 7, s, s, cv.BORDER_DEFAULT);
  return out;
}

/** Masque flou (unsharp mask), en place. */
function sharpen(cv: CV, rgb: Mat, amount: number): void {
  withMats((t) => {
    const blurred = t(new cv.Mat());
    cv.GaussianBlur(rgb, blurred, new cv.Size(0, 0), 2);
    cv.addWeighted(rgb, 1 + amount, blurred, -amount, 0, rgb);
  });
}

function paintMasks(cv: CV, rgb: Mat, masks: Point[][]): void {
  withMats((t) => {
    const polys = t(new cv.MatVector());
    for (const poly of masks) {
      if (poly.length < 3) continue;
      const m = cv.matFromArray(poly.length, 1, cv.CV_32SC2, poly.flat().map(Math.round));
      polys.push_back(m);
      m.delete();
    }
    cv.fillPoly(rgb, polys, new cv.Scalar(255, 255, 255));
  });
}

/**
 * Balance des blancs « papier blanc » : chaque canal est étiré pour que son
 * 95e centile devienne 255. Corrige les dominantes (éclairage jaune…) avant
 * la segmentation par couleur. Pure JS, en place sur RGBA.
 */
export function whiteBalance(img: RasterImage): RasterImage {
  const data = new Uint8ClampedArray(img.data);
  const gains = [0, 1, 2].map((c) => {
    const hist = new Uint32Array(256);
    for (let i = c; i < data.length; i += 4) hist[data[i]!]!++;
    const target = (data.length / 4) * 0.95;
    let acc = 0;
    let p95 = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!;
      if (acc >= target) {
        p95 = v;
        break;
      }
    }
    return p95 > 64 ? 255 / p95 : 1;
  });
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i]! * gains[0]!;
    data[i + 1] = data[i + 1]! * gains[1]!;
    data[i + 2] = data[i + 2]! * gains[2]!;
  }
  return { width: img.width, height: img.height, data };
}
