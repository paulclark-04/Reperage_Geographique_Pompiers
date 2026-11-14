/** Redimensionnement, détection des coins et redressement de perspective. */
import type { Matrix3, Point } from "@reperage/plan-schema";
import { matFromRaster, rasterFromMat, withMats, type CV } from "../cv/opencv";
import type { Quad, RasterImage } from "../types";

/** Réduit l'image pour que son plus grand côté ≤ maxSide. Renvoie le facteur appliqué. */
export function downscale(
  cv: CV,
  img: RasterImage,
  maxSide: number,
): { image: RasterImage; factor: number } {
  const side = Math.max(img.width, img.height);
  if (side <= maxSide) return { image: img, factor: 1 };
  const factor = maxSide / side;
  return withMats((t) => {
    const src = t(matFromRaster(cv, img));
    const dst = t(new cv.Mat());
    cv.resize(
      src,
      dst,
      new cv.Size(Math.round(img.width * factor), Math.round(img.height * factor)),
      0,
      0,
      cv.INTER_AREA,
    );
    return { image: rasterFromMat(cv, dst), factor };
  });
}

/** Ordonne 4 points en haut-gauche, haut-droit, bas-droit, bas-gauche. */
export function orderQuad(points: Point[]): Quad {
  const bySum = [...points].sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  const byDiff = [...points].sort((a, b) => a[0] - a[1] - (b[0] - b[1]));
  const tl = bySum[0]!;
  const br = bySum[bySum.length - 1]!;
  const bl = byDiff[0]!;
  const tr = byDiff[byDiff.length - 1]!;
  return [tl, tr, br, bl];
}

export function imageQuad(img: { width: number; height: number }): Quad {
  const w = img.width - 1;
  const h = img.height - 1;
  return [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
}

function quadArea(q: Point[]): number {
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const [x0, y0] = q[i]!;
    const [x1, y1] = q[(i + 1) % q.length]!;
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}

/**
 * Détecte le contour du plan (cadre ou feuille) : plus grand quadrilatère
 * convexe parmi les contours de Canny. Repli : rectangle orienté du plus
 * grand contour, puis bords de l'image.
 */
export function detectCorners(cv: CV, img: RasterImage): { corners: Quad; confidence: number } {
  const work = downscale(cv, img, 900);
  const inv = 1 / work.factor;
  const imgArea = work.image.width * work.image.height;
  return withMats((t) => {
    const src = t(matFromRaster(cv, work.image));
    const gray = t(new cv.Mat());
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
    const edges = t(new cv.Mat());
    cv.Canny(gray, edges, 40, 120);
    const kernel = t(cv.Mat.ones(3, 3, cv.CV_8U));
    cv.dilate(edges, edges, kernel, new cv.Point(-1, -1), 2);
    const contours = t(new cv.MatVector());
    const hierarchy = t(new cv.Mat());
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    let best: { quad: Point[]; score: number } | null = null;
    let largest: { idx: number; area: number } | null = null;
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      const area = cv.contourArea(c);
      if (!largest || area > largest.area) largest = { idx: i, area };
      if (area < imgArea * 0.12 || area > imgArea * 0.98) {
        c.delete();
        continue;
      }
      const approx = new cv.Mat();
      cv.approxPolyDP(c, approx, 0.02 * cv.arcLength(c, true), true);
      if (approx.rows === 4 && cv.isContourConvex(approx)) {
        const quad: Point[] = [];
        for (let k = 0; k < 4; k++) quad.push([approx.data32S[k * 2], approx.data32S[k * 2 + 1]]);
        const score = quadArea(quad);
        if (!best || score > best.score) best = { quad, score };
      }
      approx.delete();
      c.delete();
    }

    const scaleUp = (q: Point[]) => orderQuad(q.map(([x, y]) => [x * inv, y * inv] as Point));
    if (best) {
      const coverage = best.score / imgArea;
      return { corners: scaleUp(best.quad), confidence: Math.min(0.95, 0.55 + coverage * 0.5) };
    }
    if (largest && largest.area > imgArea * 0.1) {
      const c = contours.get(largest.idx);
      const rect = cv.minAreaRect(c);
      c.delete();
      const pts = cv.RotatedRect.points(rect) as { x: number; y: number }[];
      return { corners: scaleUp(pts.map((p) => [p.x, p.y] as Point)), confidence: 0.35 };
    }
    return { corners: imageQuad(img), confidence: 0 };
  });
}

/** Taille de sortie naturelle d'un quadrilatère, plafonnée à maxSide. */
export function rectifiedSize(q: Quad, maxSide: number): { width: number; height: number } {
  const d = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [tl, tr, br, bl] = q;
  let w = Math.max(d(tl, tr), d(bl, br));
  let h = Math.max(d(tl, bl), d(tr, br));
  const k = Math.min(1, maxSide / Math.max(w, h));
  w = Math.max(1, Math.round(w * k));
  h = Math.max(1, Math.round(h * k));
  return { width: w, height: h };
}

/** Redresse la zone `corners` de l'image : renvoie l'image et l'homographie source → redressée. */
export function rectify(
  cv: CV,
  img: RasterImage,
  corners: Quad,
  maxSide = 2400,
): { image: RasterImage; homography: Matrix3 } {
  const { width, height } = rectifiedSize(corners, maxSide);
  return withMats((t) => {
    const src = t(matFromRaster(cv, img));
    const from = t(cv.matFromArray(4, 1, cv.CV_32FC2, corners.flat()));
    const to = t(
      cv.matFromArray(4, 1, cv.CV_32FC2, [
        0,
        0,
        width - 1,
        0,
        width - 1,
        height - 1,
        0,
        height - 1,
      ]),
    );
    const h = t(cv.getPerspectiveTransform(from, to));
    const dst = t(new cv.Mat());
    cv.warpPerspective(
      src,
      dst,
      h,
      new cv.Size(width, height),
      cv.INTER_LINEAR,
      cv.BORDER_REPLICATE,
      new cv.Scalar(),
    );
    return {
      image: rasterFromMat(cv, dst),
      homography: Array.from(h.data64F as Float64Array) as Matrix3,
    };
  });
}
