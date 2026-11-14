/**
 * État du plan courant avec historique annuler/rétablir.
 *
 * - `commit(fn)` : modification enregistrée dans l'historique ;
 * - `beginLive()` puis `live(fn)` : modifications continues (glisser) avec
 *   un seul point d'historique au début du geste.
 */
import { create } from "zustand";
import type { Building, Level, PlanElement } from "@reperage/plan-schema";

const MAX_HISTORY = 100;

type PlanState = {
  building: Building | null;
  past: Building[];
  future: Building[];
  open(b: Building): void;
  close(): void;
  commit(fn: (b: Building) => Building): void;
  beginLive(): void;
  live(fn: (b: Building) => Building): void;
  undo(): void;
  redo(): void;
};

const touch = (b: Building): Building => ({
  ...b,
  metadata: { ...b.metadata, updatedAt: new Date().toISOString(), status: "draft" },
});

export const usePlanStore = create<PlanState>((set, get) => ({
  building: null,
  past: [],
  future: [],
  open: (b) => set({ building: b, past: [], future: [] }),
  close: () => set({ building: null, past: [], future: [] }),
  commit: (fn) => {
    const { building, past } = get();
    if (!building) return;
    set({
      building: touch(fn(building)),
      past: [...past.slice(-MAX_HISTORY + 1), building],
      future: [],
    });
  },
  beginLive: () => {
    const { building, past } = get();
    if (building) set({ past: [...past.slice(-MAX_HISTORY + 1), building], future: [] });
  },
  live: (fn) => {
    const { building } = get();
    if (building) set({ building: touch(fn(building)) });
  },
  undo: () => {
    const { building, past, future } = get();
    const prev = past[past.length - 1];
    if (!building || !prev) return;
    set({ building: prev, past: past.slice(0, -1), future: [building, ...future] });
  },
  redo: () => {
    const { building, past, future } = get();
    const next = future[0];
    if (!building || !next) return;
    set({ building: next, past: [...past, building], future: future.slice(1) });
  },
}));

// ---------------------------------------------------------------------------
// Transformations pures réutilisables avec commit()/live()
// ---------------------------------------------------------------------------

export const updateLevel =
  (levelId: string, fn: (l: Level) => Level) =>
  (b: Building): Building => ({
    ...b,
    levels: b.levels.map((l) => (l.id === levelId ? fn(l) : l)),
  });

export const addElement = (levelId: string, el: PlanElement) =>
  updateLevel(levelId, (l) => ({ ...l, elements: [...l.elements, el] }));

export const replaceElement = (levelId: string, el: PlanElement) =>
  updateLevel(levelId, (l) => ({
    ...l,
    elements: l.elements.map((e) => (e.id === el.id ? el : e)),
  }));

export const removeElements = (levelId: string, ids: string[]) =>
  updateLevel(levelId, (l) => ({ ...l, elements: l.elements.filter((e) => !ids.includes(e.id)) }));
