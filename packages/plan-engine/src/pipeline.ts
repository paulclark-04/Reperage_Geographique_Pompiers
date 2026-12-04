/**
 * Orchestration du pipeline. Fonctions pures (cv injecté) utilisables dans le
 * Web Worker, dans les tests Node et dans la CLI d'évaluation.
 */
import {
  mapElementPoints,
  scaleElement,
  type PlanElement,
  type Point,
} from "@reperage/plan-schema";
import type { CV } from "./cv/opencv";
import { detectColorElements } from "./steps/colors";
import { detectDoors } from "./steps/doors";
import { detectCorners, downscale, rectify } from "./steps/geometry";
import { preprocess } from "./steps/preprocess";
import { detectWalls } from "./steps/walls";
import { StepTimer } from "./timing";
import {
  DEFAULT_ANALYZE,
  DEFAULT_PREPROCESS,
  type AnalysisResult,
  type AnalyzeOptions,
  type PreprocessOptions,
  type Quad,
  type RasterImage,
  type StepTiming,
} from "./types";

export function analyze(
  cv: CV,
  img: RasterImage,
  opts: AnalyzeOptions = DEFAULT_ANALYZE,
): AnalysisResult {
  const timer = new StepTimer();
  const elements: PlanElement[] = [];
  if (opts.walls) {
    const wallOpts = { minLength: opts.minWallLength };
    const walls = timer.measure("walls", () => detectWalls(cv, img, wallOpts));
    elements.push(...walls);
    if (opts.doors) {
      elements.push(...timer.measure("doors", () => detectDoors(cv, img, walls, wallOpts)));
    }
  }
  if (opts.colors) elements.push(...timer.measure("colors", () => detectColorElements(cv, img)));
  const minConf = opts.minConfidence ?? 0;
  return { elements: elements.filter((e) => e.confidence >= minConf), timings: timer.timings };
}

/** Décale des éléments (px), ex. pour compenser un recadrage. */
export function translateElements(elements: PlanElement[], [dx, dy]: Point): PlanElement[] {
  if (dx === 0 && dy === 0) return elements;
  return elements.map((e) => mapElementPoints(e, ([x, y]) => [x + dx, y + dy]));
}

/** Convertit des éléments en px de l'image redressée vers des mètres. */
export function pixelsToMeters(elements: PlanElement[], metersPerPixel: number): PlanElement[] {
  return elements.map((e) => scaleElement(e, metersPerPixel));
}

export function metersToPixels(elements: PlanElement[], metersPerPixel: number): PlanElement[] {
  return elements.map((e) => scaleElement(e, 1 / metersPerPixel));
}

export type FullPipelineOptions = {
  /** Côté max de l'image analysée (perf. : ≈ 2000 px suffit). */
  maxSide?: number;
  /** Coins imposés (sinon détection automatique). */
  corners?: Quad;
  /** Taille redressée imposée (ex. reprise d'une annotation). */
  preprocess?: PreprocessOptions;
  analyze?: AnalyzeOptions;
};

export type FullPipelineResult = {
  corners: Quad;
  cornerConfidence: number;
  /** Facteur appliqué à l'image source avant détection des coins. */
  sourceFactor: number;
  rectified: RasterImage;
  homography: number[];
  elements: PlanElement[];
  timings: StepTiming[];
  totalMs: number;
};

/**
 * Pipeline complet photo → éléments (px redressés) : réduction, coins,
 * redressement, prétraitements, détection. Les coins renvoyés sont en px de
 * l'image SOURCE d'origine.
 */
export function runFullPipeline(
  cv: CV,
  source: RasterImage,
  opts: FullPipelineOptions = {},
): FullPipelineResult {
  const timer = new StepTimer();
  const maxSide = opts.maxSide ?? 2000;
  // On garde une image de travail un peu plus grande pour le redressement.
  const work = timer.measure("downscale", () => downscale(cv, source, Math.round(maxSide * 1.25)));
  const k = work.factor;

  let corners: Quad;
  let cornerConfidence = 1;
  if (opts.corners) {
    corners = opts.corners;
  } else {
    const det = timer.measure("corners", () => detectCorners(cv, work.image));
    corners = det.corners.map(([x, y]) => [x / k, y / k]) as Quad;
    cornerConfidence = det.confidence;
  }
  const workCorners = corners.map(([x, y]) => [x * k, y * k]) as Quad;
  const rect = timer.measure("rectify", () => rectify(cv, work.image, workCorners, maxSide));
  // Homographie exprimée depuis l'image SOURCE : H_src = H_work · diag(k, k, 1).
  const h = rect.homography;
  const homography = [h[0] * k, h[1] * k, h[2], h[3] * k, h[4] * k, h[5], h[6] * k, h[7] * k, h[8]];

  const pre = preprocess(cv, rect.image, opts.preprocess ?? DEFAULT_PREPROCESS);
  timer.timings.push(...pre.timings);
  const res = analyze(cv, pre.image, opts.analyze ?? DEFAULT_ANALYZE);
  timer.timings.push(...res.timings);

  return {
    corners,
    cornerConfidence,
    sourceFactor: k,
    rectified: rect.image,
    homography,
    elements: translateElements(res.elements, pre.offset),
    timings: timer.timings,
    totalMs: timer.total(),
  };
}
