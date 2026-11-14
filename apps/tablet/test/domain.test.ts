import { describe, expect, it } from "vitest";
import {
  createAutoElement,
  createLevel,
  createManualElement,
  type Level,
} from "@reperage/plan-schema";
import {
  buildElement,
  calibrateLevel,
  DEFAULT_TOOL_OPTIONS,
  hitTest,
  mergeDetections,
  moveElement,
  reviewQueue,
} from "../src/domain/editing";
import { fitView, rotateAt, screenToWorld, worldToScreen, zoomAt } from "../src/domain/view";

describe("transformation de vue", () => {
  const v = { scale: 20, rotation: 0.7, tx: 100, ty: 50 };

  it("monde → écran → monde", () => {
    const p = screenToWorld(v, worldToScreen(v, [3.5, -2]));
    expect(p[0]).toBeCloseTo(3.5);
    expect(p[1]).toBeCloseTo(-2);
  });

  it("le zoom et la rotation gardent le point d'ancrage fixe", () => {
    const anchor: [number, number] = [300, 200];
    const world = screenToWorld(v, anchor);
    for (const next of [zoomAt(v, 2.5, anchor), rotateAt(v, 1.1, anchor)]) {
      const s = worldToScreen(next, world);
      expect(s[0]).toBeCloseTo(anchor[0]);
      expect(s[1]).toBeCloseTo(anchor[1]);
    }
  });

  it("fitView fait tenir l'étendue dans l'écran", () => {
    const view = fitView({ minX: 0, minY: 0, maxX: 40, maxY: 20 }, 1000, 600, 0, 0);
    expect(view.scale).toBeCloseTo(25);
    expect(worldToScreen(view, [20, 10])).toEqual([500, 300]);
  });
});

describe("édition", () => {
  it("porte construite à partir de ses deux montants", () => {
    const door = buildElement(
      "door",
      [
        [0, 0],
        [0.9, 0],
      ],
      DEFAULT_TOOL_OPTIONS,
    );
    expect(door?.kind).toBe("door");
    if (door?.kind === "door") {
      expect(door.width).toBeCloseTo(0.9);
      expect(door.position).toEqual([0.45, 0]);
      expect(door.status).toBe("manual");
    }
  });

  it("une pièce demande au moins 3 points", () => {
    expect(
      buildElement(
        "room",
        [
          [0, 0],
          [1, 0],
        ],
        DEFAULT_TOOL_OPTIONS,
      ),
    ).toBeNull();
    expect(
      buildElement(
        "room",
        [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        DEFAULT_TOOL_OPTIONS,
        "Bureau",
      )?.kind,
    ).toBe("room");
  });

  it("la sélection privilégie les symboles sur les surfaces", () => {
    const room = createManualElement({
      kind: "room",
      polygon: [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
    });
    const ext = createManualElement({
      kind: "equipment",
      equipmentType: "fireExtinguisher",
      position: [5, 5],
    });
    expect(hitTest([room, ext], [5.1, 5], 0.5)?.id).toBe(ext.id);
    expect(hitTest([room, ext], [2, 2], 0.5)?.id).toBe(room.id);
  });

  it("déplacer une détection auto la confirme", () => {
    const el = createAutoElement(
      { kind: "emergencyExit", position: [1, 1], angle: 0, isFinal: false },
      0.4,
    );
    const moved = moveElement(el, 1, 2);
    expect(moved.status).toBe("confirmed");
    expect(moved.kind === "emergencyExit" && moved.position).toEqual([2, 3]);
  });

  it("étalonnage : 100 px = 5 m → 5 cm/px, géométrie mise à l'échelle", () => {
    const level: Level = {
      ...createLevel("RDC", 0),
      elements: [
        createManualElement({
          kind: "wall",
          points: [
            [0, 0],
            [2, 0],
          ],
          thickness: 0.2,
        }),
      ],
    };
    // Échelle provisoire 0,02 m/px : 2 m = 100 px.
    const out = calibrateLevel(level, [0, 0], [2, 0], 5);
    expect(out.scale.metersPerPixel).toBeCloseTo(0.05);
    expect(out.scale.method).toBe("manual");
    const wall = out.elements[0]!;
    expect(wall.kind === "wall" && wall.points[1]![0]).toBeCloseTo(5);
  });

  it("nouvelle analyse : remplace l'auto, garde le manuel et le confirmé", () => {
    const manual = createManualElement({
      kind: "wall",
      points: [
        [0, 0],
        [1, 0],
      ],
      thickness: 0.2,
    });
    const auto = createAutoElement(
      {
        kind: "wall",
        points: [
          [0, 1],
          [1, 1],
        ],
        thickness: 0.2,
      },
      0.5,
    );
    const confirmed = {
      ...createAutoElement(
        {
          kind: "wall",
          points: [
            [0, 2],
            [1, 2],
          ],
          thickness: 0.2,
        },
        0.5,
      ),
      status: "confirmed" as const,
    };
    const fresh = createAutoElement(
      {
        kind: "wall",
        points: [
          [0, 3],
          [1, 3],
        ],
        thickness: 0.2,
      },
      0.6,
    );
    const level = { ...createLevel("RDC", 0), elements: [manual, auto, confirmed] };
    const ids = mergeDetections(level, [fresh]).elements.map((e) => e.id);
    expect(ids).toEqual([manual.id, confirmed.id, fresh.id]);
    expect(reviewQueue([manual, auto, confirmed, fresh]).map((e) => e.id)).toEqual([
      auto.id,
      fresh.id,
    ]);
  });
});
