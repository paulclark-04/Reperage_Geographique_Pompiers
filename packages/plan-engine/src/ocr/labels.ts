/** Post-traitement OCR → étiquettes du plan (logique pure, testable). */
import { createAutoElement, guessLevelOrder, type PlanElement } from "@reperage/plan-schema";
import type { OcrLine } from "../types";

/** Mots fréquents sur les plans mais inutiles comme noms de pièces. */
const NOISE =
  /^(plan|d'?evacuation|evacuation|legende|legend|incendie|vous etes ici|you are here)$/i;

/** Nettoie un texte OCR ; renvoie null s'il n'est pas exploitable. */
export function cleanOcrText(raw: string): string | null {
  const text = raw
    .replace(/[|_~^`¬]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const alnum = text.replace(/[^\p{L}\p{N}]/gu, "");
  if (alnum.length < 2) return null;
  // Trop de symboles par rapport aux lettres/chiffres → bruit de lecture.
  if (alnum.length / text.replace(/\s/g, "").length < 0.6) return null;
  const norm = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (NOISE.test(norm)) return null;
  return text;
}

export type LabelOptions = {
  minConfidence?: number;
  /** Facteur entre l'image passée à l'OCR et l'image redressée (ex. 0.5 si l'OCR a vu une image 2×). */
  scale?: number;
};

/**
 * Fusionne les libellés écrits sur plusieurs lignes (« BUREAU » au-dessus de
 * « DIRECTION ») : lignes de hauteur proche, centrées sur le même axe et
 * séparées verticalement de moins d'une hauteur de texte.
 */
export function mergeStackedLines(lines: OcrLine[]): OcrLine[] {
  const sorted = [...lines].sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const used = new Set<number>();
  const out: OcrLine[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (used.has(i)) continue;
    let cur = { ...sorted[i]!, bbox: { ...sorted[i]!.bbox } };
    for (let j = i + 1; j < sorted.length; j++) {
      if (used.has(j)) continue;
      const n = sorted[j]!;
      const h = cur.bbox.y1 - cur.bbox.y0;
      const nh = n.bbox.y1 - n.bbox.y0;
      const gap = n.bbox.y0 - cur.bbox.y1;
      if (gap > Math.max(h, nh) * 1.0) break;
      const cx = (cur.bbox.x0 + cur.bbox.x1) / 2;
      const ncx = (n.bbox.x0 + n.bbox.x1) / 2;
      const similarHeight = Math.abs(h - nh) <= 0.35 * Math.max(h, nh);
      const aligned =
        Math.abs(cx - ncx) <=
        (0.6 * Math.max(cur.bbox.x1 - cur.bbox.x0, n.bbox.x1 - n.bbox.x0)) / 2 + h;
      const words = (t: string) => t.trim().split(/\s+/).length;
      // Noms de pièces courts uniquement : on ne fusionne pas les paragraphes de consignes.
      const short = words(cur.text) + words(n.text) <= 4;
      if (gap >= -0.3 * h && similarHeight && aligned && short) {
        cur = {
          lineHeight: Math.max(cur.lineHeight ?? h, nh),
          text: `${cur.text} ${n.text}`,
          confidence: Math.min(cur.confidence, n.confidence),
          bbox: {
            x0: Math.min(cur.bbox.x0, n.bbox.x0),
            y0: cur.bbox.y0,
            x1: Math.max(cur.bbox.x1, n.bbox.x1),
            y1: n.bbox.y1,
          },
        };
        used.add(j);
      }
    }
    out.push(cur);
  }
  return out;
}

/** Fragment court sans chiffre et peu sûr (« WE », « of »…) : bruit probable. */
function isShortNoise(text: string, confidence: number): boolean {
  const alnum = text.replace(/[^\p{L}\p{N}]/gu, "");
  return alnum.length <= 3 && !/\d/.test(alnum) && confidence < 85;
}

/** Convertit les lignes OCR en éléments `label` (px de l'image redressée). */
export function ocrLinesToLabels(lines: OcrLine[], opts: LabelOptions = {}): PlanElement[] {
  const minConf = opts.minConfidence ?? 55;
  const k = opts.scale ?? 1;
  const out: PlanElement[] = [];
  const kept = lines.filter((l) => l.confidence >= minConf && !isShortNoise(l.text, l.confidence));
  for (const line of mergeStackedLines(kept)) {
    const text = cleanOcrText(line.text);
    if (!text) continue;
    const { x0, y0, x1, y1 } = line.bbox;
    out.push(
      createAutoElement(
        {
          kind: "label",
          text,
          position: [((x0 + x1) / 2) * k, ((y0 + y1) / 2) * k],
          height: Math.max(1, (line.lineHeight ?? y1 - y0) * k),
        },
        line.confidence / 100,
      ),
    );
  }
  return out;
}

/** Cherche un libellé de niveau (RDC, R+1, 1er étage…) parmi les lignes OCR. */
export function findLevelLabel(lines: OcrLine[]): { label: string; order: number } | null {
  let best: { label: string; order: number; h: number } | null = null;
  for (const l of lines) {
    const text = l.text.trim();
    const order = guessLevelOrder(text);
    if (order === null || text.length > 30) continue;
    const h = l.bbox.y1 - l.bbox.y0;
    if (!best || h > best.h) best = { label: text, order, h };
  }
  return best ? { label: best.label, order: best.order } : null;
}
