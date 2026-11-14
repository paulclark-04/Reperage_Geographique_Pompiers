/** Ajustement manuel des 4 coins du plan avant redressement (grosses poignées). */
import { useRef } from "react";
import type { Quad } from "@reperage/plan-engine";
import { applyCorners, cancelCorners, resetCornersToImage, setCorners } from "../app/actions";
import type { LevelWork } from "../store/uiStore";
import { useUiStore } from "../store/uiStore";
import { useRasterUrl } from "./hooks";

const LABELS = ["Haut gauche", "Haut droit", "Bas droit", "Bas gauche"];

export function CornerEditor({
  levelId,
  work,
  hasPlan,
}: {
  levelId: string;
  work: LevelWork;
  hasPlan: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const raster = work.source?.raster;
  const url = useRasterUrl(raster);
  const corners = work.corners;
  if (!raster || !corners) return null;
  const r = Math.max(raster.width, raster.height) * 0.022;

  const toImage = (e: React.PointerEvent): [number, number] => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return [
      Math.max(0, Math.min(raster.width - 1, p.x)),
      Math.max(0, Math.min(raster.height - 1, p.y)),
    ];
  };

  const onMove = (e: React.PointerEvent) => {
    const i = dragging.current;
    if (i === null) return;
    const next = [...corners] as Quad;
    next[i] = toImage(e);
    setCorners(levelId, next);
  };

  const conf = work.cornerConfidence;
  return (
    <div className="body">
      <div className="stage" style={{ background: "#222" }}>
        <svg
          ref={svgRef}
          viewBox={`${-r} ${-r} ${raster.width + 2 * r} ${raster.height + 2 * r}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerMove={onMove}
          onPointerUp={() => (dragging.current = null)}
          onPointerCancel={() => (dragging.current = null)}
        >
          {url && <image href={url} width={raster.width} height={raster.height} />}
          <polygon
            points={corners.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="rgba(255,176,32,0.12)"
            stroke="#ffb020"
            strokeWidth={r * 0.25}
          />
          {corners.map(([x, y], i) => (
            <g key={i}>
              <circle
                cx={x}
                cy={y}
                r={r}
                fill="rgba(255,176,32,0.35)"
                stroke="#ffb020"
                strokeWidth={r * 0.2}
                style={{ cursor: "grab" }}
                onPointerDown={(e) => {
                  (e.target as Element).setPointerCapture(e.pointerId);
                  dragging.current = i;
                }}
                aria-label={`Coin ${LABELS[i]}`}
              />
              <circle cx={x} cy={y} r={r * 0.15} fill="#fff" pointerEvents="none" />
            </g>
          ))}
        </svg>
        <div className="hint">
          Placez les 4 coins autour du <strong>dessin du plan</strong> (sans la légende ni les
          consignes).
          {conf !== undefined && (
            <span className="muted">
              Détection auto :{" "}
              {conf > 0.6 ? "fiable" : conf > 0.3 ? "à vérifier" : "échec — coins = image entière"}
            </span>
          )}
        </div>
      </div>
      <aside className="side">
        <section>
          <h3>Redressement</h3>
          <button className="btn primary" onClick={() => void applyCorners(levelId, corners)}>
            Redresser et analyser
          </button>
          <button
            className="btn"
            onClick={() => useUiStore.getState().set({ dialog: { kind: "preprocess" } })}
          >
            Prétraitements…
          </button>
          <button className="btn" onClick={() => resetCornersToImage(levelId)}>
            Image entière
          </button>
          {hasPlan && (
            <button className="btn" onClick={() => cancelCorners(levelId)}>
              Annuler
            </button>
          )}
        </section>
        <p className="muted">
          L'homographie appliquée est enregistrée : on peut toujours revenir à la photo source.
        </p>
      </aside>
    </div>
  );
}
