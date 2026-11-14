/**
 * Chargement d'OpenCV.js (WASM) et conversions RasterImage ↔ cv.Mat.
 *
 * ⚠️ Le module Emscripten exporté est « thenable » (il possède `.then`) : ne
 * jamais faire `await cvModule` directement (boucle infinie). On attend
 * `onRuntimeInitialized` puis on renvoie le module enveloppé dans un objet.
 */
import type { RasterImage } from "../types";

/** Typage volontairement lâche : l'API OpenCV.js est très large. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CV = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Mat = any;

let loading: Promise<{ cv: CV }> | null = null;

/** Fournit le module OpenCV brut (non initialisé). Remplaçable pour Node. */
export type OpenCvProvider = () => Promise<{ cv: CV }>;

let provider: OpenCvProvider = () => import("./opencv-box").then(({ box }) => ({ cv: box.cv }));

/**
 * Remplace la façon d'obtenir le module (ex. `createRequire` sous Node/vitest,
 * dont le chargeur ESM se bloque sur l'espace de noms « thenable »).
 */
export function setOpenCvProvider(p: OpenCvProvider): void {
  provider = p;
  loading = null;
}

export function loadOpenCv(): Promise<{ cv: CV }> {
  if (!loading) {
    loading = provider().then(
      ({ cv }) =>
        new Promise<{ cv: CV }>((resolve, reject) => {
          if (cv.Mat) return resolve({ cv });
          const timeout = setTimeout(
            () => reject(new Error("OpenCV.js n'a pas pu s'initialiser")),
            60_000,
          );
          const done = () => {
            clearTimeout(timeout);
            resolve({ cv });
          };
          cv.onRuntimeInitialized = done;
          // Filet de sécurité si l'initialisation a eu lieu avant l'abonnement.
          const poll = setInterval(() => {
            if (cv.Mat) {
              clearInterval(poll);
              done();
            }
          }, 50);
        }),
    );
  }
  return loading;
}

/** Copie une RasterImage RGBA dans un cv.Mat CV_8UC4 (à libérer par l'appelant). */
export function matFromRaster(cv: CV, img: RasterImage): Mat {
  const mat = new cv.Mat(img.height, img.width, cv.CV_8UC4);
  mat.data.set(img.data);
  return mat;
}

/** Convertit un cv.Mat (GRAY, RGB ou RGBA) en RasterImage RGBA. */
export function rasterFromMat(cv: CV, mat: Mat): RasterImage {
  let rgba = mat;
  if (mat.type() === cv.CV_8UC1) {
    rgba = new cv.Mat();
    cv.cvtColor(mat, rgba, cv.COLOR_GRAY2RGBA);
  } else if (mat.type() === cv.CV_8UC3) {
    rgba = new cv.Mat();
    cv.cvtColor(mat, rgba, cv.COLOR_RGB2RGBA);
  }
  const out: RasterImage = {
    width: rgba.cols,
    height: rgba.rows,
    data: new Uint8ClampedArray(rgba.data),
  };
  if (rgba !== mat) rgba.delete();
  return out;
}

/**
 * Exécute `fn` en libérant automatiquement les Mat enregistrés via `track`.
 * Évite les fuites mémoire WASM, fréquentes avec OpenCV.js.
 */
export function withMats<T>(fn: (track: <M extends Mat>(m: M) => M) => T): T {
  const mats: Mat[] = [];
  const track = <M extends Mat>(m: M): M => {
    mats.push(m);
    return m;
  };
  try {
    return fn(track);
  } finally {
    for (const m of mats) {
      if (m && !m.isDeleted?.()) m.delete();
    }
  }
}
