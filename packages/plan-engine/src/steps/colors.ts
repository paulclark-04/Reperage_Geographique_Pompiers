/**
 * Détection par couleur (NF X 08-070 / ISO 7010) sans apprentissage :
 *  - VERT  → issues de secours (pictogrammes compacts) et cheminements (zones allongées/étendues) ;
 *  - ROUGE → matériel incendie (pictogrammes compacts, type à préciser) ;
 *  - BLEU  → candidat « Vous êtes ici » (au plus un, confiance faible).
 *
 * Seuils HSV OpenCV (H ∈ [0,180]). Ils supposent une balance des blancs correcte.
 */
import { createAutoElement, type PlanElement, type Point } from "@reperage/plan-schema";
import { matFromRaster, withMats, type CV, type Mat } from "../cv/opencv";
import type { RasterImage } from "../types";

type HsvRange = { lo: [number, number, number]; hi: [number, number, number] };

export const COLOR_RANGES: Record<"green" | "red" | "blue", HsvRange[]> = {
  green: [{ lo: [35, 60, 50], hi: [90, 255, 255] }],
  red: [
    { lo: [0, 75, 60], hi: [10, 255, 255] },
    { lo: [165, 75, 60], hi: [180, 255, 255] },
  ],
  blue: [{ lo: [95, 90, 50], hi: [130, 255, 255] }],
};

export type Blob = {
  x: number;
  y: number;
  w: number;
  h: number;
  area: number;
  /** Polygone du contour (px). */
  polygon: Point[];
  touchesBorder: boolean;
};

/** Classe un blob de couleur ; logique pure, testable sans OpenCV. */
export function classifyBlob(
  color: "green" | "red" | "blue",
  b: Blob,
  imgSide: number,
): { kind: "exit" | "route" | "equipment" | "youAreHere" | "ignore"; confidence: number } {
  const longSide = Math.max(b.w, b.h);
  const shortSide = Math.max(1, Math.min(b.w, b.h));
  const aspect = longSide / shortSide;
  const fill = b.area / Math.max(1, b.w * b.h);
  const maxPicto = imgSide * 0.05;
  const isCompact = aspect <= 2.6 && fill >= 0.45 && longSide <= maxPicto;

  if (color === "green") {
    if (isCompact) return { kind: "exit", confidence: 0.35 + 0.4 * fill - 0.05 * (aspect - 1) };
    if (b.touchesBorder && longSide > imgSide * 0.3) return { kind: "ignore", confidence: 0 };
    // Cheminement : allongé (ligne, tirets) ou zone étendue (bande).
    if (aspect >= 2.6 || longSide > maxPicto)
      return {
        kind: "route",
        confidence: Math.min(0.8, 0.4 + Math.min(0.4, longSide / (imgSide * 0.5))),
      };
    return { kind: "ignore", confidence: 0 };
  }
  if (color === "red") {
    if (isCompact) return { kind: "equipment", confidence: 0.3 + 0.4 * fill - 0.05 * (aspect - 1) };
    return { kind: "ignore", confidence: 0 };
  }
  if (isCompact) return { kind: "youAreHere", confidence: 0.25 };
  return { kind: "ignore", confidence: 0 };
}

export function detectColorElements(cv: CV, img: RasterImage): PlanElement[] {
  const side = Math.max(img.width, img.height);
  const minArea = Math.max(25, img.width * img.height * 0.000015);
  const elements: PlanElement[] = [];
  let bestBlue: { b: Blob; conf: number } | null = null;

  withMats((t) => {
    const rgba = t(matFromRaster(cv, img));
    const rgb = t(new cv.Mat());
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
    const hsv = t(new cv.Mat());
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);

    for (const color of ["green", "red", "blue"] as const) {
      const mask = t(colorMask(cv, hsv, COLOR_RANGES[color]));
      const kernel = t(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)));
      cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, kernel);
      for (const b of blobs(cv, mask, minArea)) {
        const { kind, confidence } = classifyBlob(color, b, side);
        const center: Point = [b.x + b.w / 2, b.y + b.h / 2];
        if (kind === "exit")
          elements.push(
            createAutoElement(
              { kind: "emergencyExit", position: center, angle: 0, isFinal: false },
              confidence,
            ),
          );
        else if (kind === "route")
          elements.push(
            createAutoElement(
              { kind: "evacuationRoute", polygon: b.polygon, alternate: false },
              confidence,
            ),
          );
        else if (kind === "equipment")
          elements.push(
            createAutoElement(
              { kind: "equipment", equipmentType: "unknownFire", position: center },
              confidence,
            ),
          );
        else if (kind === "youAreHere" && (!bestBlue || b.area > bestBlue.b.area))
          bestBlue = { b, conf: confidence };
      }
    }
  });

  const blue = bestBlue as { b: Blob; conf: number } | null;
  if (blue) {
    elements.push(
      createAutoElement(
        { kind: "youAreHere", position: [blue.b.x + blue.b.w / 2, blue.b.y + blue.b.h / 2] },
        blue.conf,
      ),
    );
  }
  return elements;
}

function colorMask(cv: CV, hsv: Mat, ranges: HsvRange[]): Mat {
  const out = cv.Mat.zeros(hsv.rows, hsv.cols, cv.CV_8U);
  withMats((t) => {
    for (const r of ranges) {
      const lo = t(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), new cv.Scalar(...r.lo)));
      const hi = t(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), new cv.Scalar(...r.hi)));
      const m = t(new cv.Mat());
      cv.inRange(hsv, lo, hi, m);
      cv.bitwise_or(out, m, out);
    }
  });
  return out;
}

function blobs(cv: CV, mask: Mat, minArea: number): Blob[] {
  return withMats((t) => {
    const contours = t(new cv.MatVector());
    const hierarchy = t(new cv.Mat());
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const out: Blob[] = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      const area = cv.contourArea(c);
      if (area >= minArea) {
        const r = cv.boundingRect(c);
        const approx = new cv.Mat();
        cv.approxPolyDP(c, approx, 2, true);
        const polygon: Point[] = [];
        for (let k = 0; k < approx.rows; k++)
          polygon.push([approx.data32S[k * 2], approx.data32S[k * 2 + 1]]);
        approx.delete();
        if (polygon.length >= 3) {
          out.push({
            x: r.x,
            y: r.y,
            w: r.width,
            h: r.height,
            area,
            polygon,
            touchesBorder:
              r.x <= 1 ||
              r.y <= 1 ||
              r.x + r.width >= mask.cols - 1 ||
              r.y + r.height >= mask.rows - 1,
          });
        }
      }
      c.delete();
    }
    return out;
  });
}
