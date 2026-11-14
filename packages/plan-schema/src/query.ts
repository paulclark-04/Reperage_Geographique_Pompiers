/** Recherche et rattachement des textes aux pièces. */
import { elementAnchor, pointInPolygon } from "./geometry";
import type { Building, Label, Level, PlanElement, Room } from "./types";

/** Normalise un texte pour la recherche : minuscules, sans accents ni ponctuation. */
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type SearchHit = {
  levelId: string;
  element: PlanElement;
  text: string;
  /** Plus petit = meilleur. */
  rank: number;
};

/**
 * Recherche « bureau », « salle 12 », « 2104 »… dans les noms de pièces et
 * les étiquettes de tous les niveaux. Tous les mots de la requête doivent
 * apparaître (préfixe de mot accepté).
 */
export function searchBuilding(building: Building, query: string): SearchHit[] {
  const terms = normalizeText(query).split(" ").filter(Boolean);
  if (terms.length === 0) return [];
  const hits: SearchHit[] = [];
  for (const level of building.levels) {
    for (const el of level.elements) {
      const text = el.kind === "room" ? el.name : el.kind === "label" ? el.text : undefined;
      if (!text) continue;
      const words = normalizeText(text).split(" ");
      const rank = matchRank(words, terms);
      if (rank !== null)
        hits.push({
          levelId: level.id,
          element: el,
          text,
          rank: rank + (el.kind === "room" ? 0 : 0.5),
        });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank);
}

function matchRank(words: string[], terms: string[]): number | null {
  let rank = 0;
  for (const t of terms) {
    if (words.includes(t)) continue;
    if (words.some((w) => w.startsWith(t))) {
      rank += 1;
      continue;
    }
    if (words.join("").includes(t)) {
      rank += 2;
      continue;
    }
    return null;
  }
  return rank;
}

/**
 * Rattache chaque étiquette à la pièce qui la contient et, si la pièce n'a
 * pas de nom, lui donne le texte de l'étiquette. Renvoie un nouveau niveau.
 */
export function attachLabelsToRooms(level: Level): Level {
  const rooms = level.elements.filter((e): e is Room => e.kind === "room");
  const names = new Map<string, string[]>();
  const elements = level.elements.map((el) => {
    if (el.kind !== "label") return el;
    const room = rooms.find((r) => pointInPolygon(el.position, r.polygon));
    if (!room) return el;
    names.set(room.id, [...(names.get(room.id) ?? []), el.text]);
    return { ...el, roomId: room.id } satisfies Label;
  });
  return {
    ...level,
    elements: elements.map((el) =>
      el.kind === "room" && !el.name && names.has(el.id)
        ? { ...el, name: names.get(el.id)!.join(" ") }
        : el,
    ),
  };
}

/** Éléments à afficher pour un résultat de recherche (pièce + étiquette liée). */
export function hitFocusPoint(hit: SearchHit): [number, number] {
  return elementAnchor(hit.element);
}
