import { SCHEMA_VERSION } from "./schema";
import type { Building, Level, PlanElement, Scale } from "./types";

/** Génère un identifiant unique (crypto.randomUUID si disponible). */
export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Échelle provisoire utilisée avant tout étalonnage : 2 cm par pixel
 * (une image redressée de 2000 px représente alors 40 m). Incertitude 100 %.
 */
export const PROVISIONAL_METERS_PER_PIXEL = 0.02;

export function provisionalScale(): Scale {
  return { metersPerPixel: PROVISIONAL_METERS_PER_PIXEL, method: "provisional", uncertainty: 1 };
}

export function createBuilding(name: string, now: Date = new Date()): Building {
  const iso = now.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name,
    levels: [],
    layers: [],
    metadata: { createdAt: iso, updatedAt: iso, version: 0, status: "draft" },
  };
}

export function createLevel(label: string, order: number): Level {
  return { id: newId(), label, order, scale: provisionalScale(), elements: [] };
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** Données d'un nouvel élément ; id, status, source et confiance sont complétés. */
export type NewElementInput = DistributiveOmit<
  PlanElement,
  "id" | "status" | "source" | "confidence"
> &
  Partial<Pick<PlanElement, "id" | "status" | "source" | "confidence">>;

/** Crée un élément ajouté manuellement (confiance 1, statut « manual »). */
export function createManualElement(input: NewElementInput): PlanElement {
  return {
    id: newId(),
    status: "manual",
    source: "manual",
    confidence: 1,
    ...input,
  } as PlanElement;
}

/** Crée un élément détecté automatiquement. */
export function createAutoElement(input: NewElementInput, confidence: number): PlanElement {
  return {
    id: newId(),
    status: "auto",
    source: "auto",
    ...input,
    confidence: Math.max(0, Math.min(1, confidence)),
  } as PlanElement;
}

/** Libellés de niveau usuels → ordre vertical. Renvoie null si non reconnu. */
export function guessLevelOrder(label: string): number | null {
  const s = label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
  if (/\b(rdc|rez[- ]de[- ]chaussee|ground floor|piano terra)\b/.test(s)) return 0;
  const rPlus = s.match(/\br\s*([+-])\s*(\d+)\b/);
  if (rPlus) return (rPlus[1] === "-" ? -1 : 1) * Number(rPlus[2]);
  const signed = s.match(/^([+-])\s*(\d+)$/);
  if (signed) return (signed[1] === "-" ? -1 : 1) * Number(signed[2]);
  const niveau = s.match(/\b(?:niveau|level|n)\s*([+-]?\d+)\b/);
  if (niveau) return Number(niveau[1]);
  if (/\b(1er|premier|first)\b/.test(s)) return 1;
  const nth = s.match(/\b(\d+)\s*(?:e|eme|er)\b.*etage/);
  if (nth) return Number(nth[1]);
  if (/\b(sous[- ]sol|seminterrato|basement)\b/.test(s)) return -1;
  return null;
}
