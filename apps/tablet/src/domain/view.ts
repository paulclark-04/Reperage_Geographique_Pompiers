/**
 * Transformation de vue (monde en mètres → écran en px) : zoom, panoramique,
 * rotation. Fonctions pures, testées unitairement.
 *
 *   écran = T(tx, ty) · R(rotation) · S(scale) · monde
 */
import type { BBox, Point } from "@reperage/plan-schema";

export type View = {
  /** Pixels écran par mètre. */
  scale: number;
  /** Rotation en radians (sens horaire à l'écran). */
  rotation: number;
  tx: number;
  ty: number;
};

export const IDENTITY_VIEW: View = { scale: 1, rotation: 0, tx: 0, ty: 0 };

export function worldToScreen(v: View, [x, y]: Point): Point {
  const c = Math.cos(v.rotation);
  const s = Math.sin(v.rotation);
  return [v.tx + v.scale * (c * x - s * y), v.ty + v.scale * (s * x + c * y)];
}

export function screenToWorld(v: View, [sx, sy]: Point): Point {
  const c = Math.cos(v.rotation);
  const s = Math.sin(v.rotation);
  const dx = (sx - v.tx) / v.scale;
  const dy = (sy - v.ty) / v.scale;
  return [c * dx + s * dy, -s * dx + c * dy];
}

/** Attribut SVG `transform` correspondant. */
export function viewToSvgTransform(v: View): string {
  return `translate(${v.tx} ${v.ty}) rotate(${(v.rotation * 180) / Math.PI}) scale(${v.scale})`;
}

/** Zoom de facteur `k` autour du point écran `anchor` (le point reste fixe). */
export function zoomAt(v: View, k: number, anchor: Point, limits = { min: 0.5, max: 2000 }): View {
  const scale = Math.max(limits.min, Math.min(limits.max, v.scale * k));
  const world = screenToWorld(v, anchor);
  const next = { ...v, scale };
  const moved = worldToScreen(next, world);
  return { ...next, tx: next.tx + anchor[0] - moved[0], ty: next.ty + anchor[1] - moved[1] };
}

/** Rotation de `da` radians autour du point écran `anchor`. */
export function rotateAt(v: View, da: number, anchor: Point): View {
  const world = screenToWorld(v, anchor);
  const next = { ...v, rotation: v.rotation + da };
  const moved = worldToScreen(next, world);
  return { ...next, tx: next.tx + anchor[0] - moved[0], ty: next.ty + anchor[1] - moved[1] };
}

export function pan(v: View, dx: number, dy: number): View {
  return { ...v, tx: v.tx + dx, ty: v.ty + dy };
}

/**
 * Vue qui fait tenir la boîte `bbox` (mètres) dans un écran `w`×`h` avec la
 * rotation donnée et une marge.
 */
export function fitView(bbox: BBox, w: number, h: number, rotation = 0, margin = 24): View {
  const corners: Point[] = [
    [bbox.minX, bbox.minY],
    [bbox.maxX, bbox.minY],
    [bbox.maxX, bbox.maxY],
    [bbox.minX, bbox.maxY],
  ];
  const rotated = corners.map((p) => worldToScreen({ scale: 1, rotation, tx: 0, ty: 0 }, p));
  const xs = rotated.map((p) => p[0]);
  const ys = rotated.map((p) => p[1]);
  const bw = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
  const bh = Math.max(1e-6, Math.max(...ys) - Math.min(...ys));
  const scale = Math.max(1e-3, Math.min((w - 2 * margin) / bw, (h - 2 * margin) / bh));
  const center: Point = [(bbox.minX + bbox.maxX) / 2, (bbox.minY + bbox.maxY) / 2];
  const base: View = { scale, rotation, tx: 0, ty: 0 };
  const c = worldToScreen(base, center);
  return { ...base, tx: w / 2 - c[0], ty: h / 2 - c[1] };
}

/** Centre la vue sur un point du monde sans changer zoom ni rotation. */
export function centerOn(v: View, p: Point, w: number, h: number): View {
  const s = worldToScreen(v, p);
  return pan(v, w / 2 - s[0], h / 2 - s[1]);
}
