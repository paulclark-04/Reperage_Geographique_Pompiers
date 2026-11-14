/**
 * Logique d'édition (pure) : outils, création d'éléments à partir des points
 * saisis, sélection, déplacement, étalonnage. Aucune dépendance React.
 */
import {
  createManualElement,
  distance,
  distanceToElement,
  mapElementPoints,
  rescaleLevel,
  type ElementKind,
  type EquipmentType,
  type Level,
  type PlanElement,
  type Point,
  type Scale,
} from "@reperage/plan-schema";

export type ToolId =
  | "select"
  | "pan"
  | "wall"
  | "door"
  | "emergencyExit"
  | "equipment"
  | "room"
  | "stair"
  | "route"
  | "label"
  | "youAreHere"
  | "calibrate"
  | "entrance";

/** Nombre de points nécessaires (null = polyligne/polygone libre, terminée par l'utilisateur). */
export const TOOL_POINTS: Record<ToolId, number | null> = {
  select: 0,
  pan: 0,
  wall: null,
  door: 2,
  emergencyExit: 1,
  equipment: 1,
  room: null,
  stair: null,
  route: null,
  label: 1,
  youAreHere: 1,
  calibrate: 2,
  entrance: 1,
};

/** Minimum de points pour terminer un tracé libre. */
export const MIN_FREE_POINTS: Partial<Record<ToolId, number>> = {
  wall: 2,
  route: 2,
  room: 3,
  stair: 3,
};

export const TOOL_LABELS_FR: Record<ToolId, string> = {
  select: "Sélection",
  pan: "Déplacer la vue",
  wall: "Mur",
  door: "Porte",
  emergencyExit: "Issue de secours",
  equipment: "Équipement",
  room: "Pièce",
  stair: "Escalier",
  route: "Cheminement",
  label: "Texte",
  youAreHere: "Vous êtes ici",
  calibrate: "Étalonner l'échelle",
  entrance: "Entrée de référence",
};

export const TOOL_HINTS_FR: Record<ToolId, string> = {
  select: "Touchez un élément pour le sélectionner, faites-le glisser pour le déplacer.",
  pan: "Faites glisser pour déplacer la vue.",
  wall: "Touchez les points du mur, puis « Terminer ».",
  door: "Touchez les deux montants de la porte.",
  emergencyExit: "Touchez l'emplacement de l'issue.",
  equipment: "Choisissez le type, puis touchez son emplacement.",
  room: "Touchez les coins de la pièce, puis « Terminer ».",
  stair: "Touchez les coins de l'escalier, puis « Terminer ».",
  route: "Touchez les points du cheminement, puis « Terminer ».",
  label: "Touchez l'emplacement du texte.",
  youAreHere: "Touchez l'emplacement « Vous êtes ici ».",
  calibrate: "Touchez deux points dont vous connaissez la distance réelle.",
  entrance: "Touchez la porte ou l'issue par laquelle arrivent les secours.",
};

export type ToolOptions = {
  equipmentType: EquipmentType;
  wallThickness: number;
  doorWidthDefault: number;
};

export const DEFAULT_TOOL_OPTIONS: ToolOptions = {
  equipmentType: "fireExtinguisher",
  wallThickness: 0.2,
  doorWidthDefault: 0.9,
};

/**
 * Construit l'élément correspondant aux points saisis. `text` est requis pour
 * l'outil Texte (et optionnel pour Pièce). Renvoie null si incomplet.
 */
export function buildElement(
  tool: ToolId,
  points: Point[],
  opts: ToolOptions,
  text?: string,
): PlanElement | null {
  const p0 = points[0];
  switch (tool) {
    case "wall":
      return points.length >= 2
        ? createManualElement({ kind: "wall", points, thickness: opts.wallThickness })
        : null;
    case "door": {
      if (points.length < 2) return null;
      const [a, b] = points as [Point, Point];
      return createManualElement({
        kind: "door",
        position: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        width: Math.max(0.3, distance(a, b)),
        angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
        swing: "unknown",
      });
    }
    case "emergencyExit":
      return p0
        ? createManualElement({ kind: "emergencyExit", position: p0, angle: 0, isFinal: false })
        : null;
    case "equipment":
      return p0
        ? createManualElement({
            kind: "equipment",
            equipmentType: opts.equipmentType,
            position: p0,
          })
        : null;
    case "youAreHere":
      return p0 ? createManualElement({ kind: "youAreHere", position: p0 }) : null;
    case "label":
      return p0 && text ? createManualElement({ kind: "label", position: p0, text }) : null;
    case "room":
      return points.length >= 3
        ? createManualElement({ kind: "room", polygon: points, ...(text ? { name: text } : {}) })
        : null;
    case "stair":
      return points.length >= 3
        ? createManualElement({ kind: "stair", polygon: points, connectsLevelIds: [] })
        : null;
    case "route":
      return points.length >= 2
        ? createManualElement({ kind: "evacuationRoute", path: points, alternate: false })
        : null;
    default:
      return null;
  }
}

/**
 * Élément le plus proche du point (mètres) dans la tolérance, en privilégiant
 * les symboles ponctuels puis les traits, enfin les surfaces.
 */
export function hitTest(
  elements: PlanElement[],
  p: Point,
  tolerance: number,
  visible: (el: PlanElement) => boolean = () => true,
): PlanElement | null {
  const priority: Record<ElementKind, number> = {
    youAreHere: 0,
    equipment: 0,
    emergencyExit: 0,
    label: 1,
    door: 1,
    wall: 2,
    evacuationRoute: 3,
    stair: 3,
    elevator: 3,
    room: 4,
  };
  let best: { el: PlanElement; score: number } | null = null;
  for (const el of elements) {
    if (!visible(el)) continue;
    const d = distanceToElement(p, el);
    if (d > tolerance) continue;
    const score = priority[el.kind] * tolerance * 2 + d;
    if (!best || score < best.score) best = { el, score };
  }
  return best?.el ?? null;
}

/** Translation d'un élément ; une modification manuelle confirme l'élément. */
export function moveElement(el: PlanElement, dx: number, dy: number): PlanElement {
  return confirm(mapElementPoints(el, ([x, y]) => [x + dx, y + dy]));
}

/** Un élément auto vérifié par l'utilisateur passe au statut « confirmed ». */
export function confirm(el: PlanElement): PlanElement {
  return el.status === "auto" ? { ...el, status: "confirmed" } : el;
}

/**
 * Étalonnage manuel : deux points (mètres, échelle actuelle) et la distance
 * réelle. Renvoie le niveau ré-échelonné avec méthode et incertitude.
 * Incertitude : ±2 px de pointage aux deux extrémités + 1 % de saisie.
 */
export function calibrateLevel(level: Level, a: Point, b: Point, realDistance: number): Level {
  const mpp = level.scale.metersPerPixel;
  const pixels = distance(a, b) / mpp;
  if (pixels < 1 || realDistance <= 0)
    throw new Error("Étalonnage impossible : points trop proches");
  const newMpp = realDistance / pixels;
  const scale: Scale = {
    metersPerPixel: newMpp,
    method: "manual",
    uncertainty: Math.min(1, 4 / pixels + 0.01),
    calibration: {
      p1: [a[0] / mpp, a[1] / mpp],
      p2: [b[0] / mpp, b[1] / mpp],
      distanceMeters: realDistance,
    },
  };
  return rescaleLevel(level, scale);
}

/** Éléments à vérifier en priorité : détections auto, confiance croissante. */
export function reviewQueue(elements: PlanElement[], maxConfidence = 1): PlanElement[] {
  return elements
    .filter((e) => e.status === "auto" && e.confidence <= maxConfidence)
    .sort((a, b) => a.confidence - b.confidence);
}

/** Remplace les détections auto d'un niveau en conservant le travail manuel/confirmé. */
export function mergeDetections(
  level: Level,
  detected: PlanElement[],
  kinds?: ElementKind[],
): Level {
  const replaced = (e: PlanElement) => e.status === "auto" && (!kinds || kinds.includes(e.kind));
  return { ...level, elements: [...level.elements.filter((e) => !replaced(e)), ...detected] };
}
