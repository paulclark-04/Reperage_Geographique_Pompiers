/** Panneau du mode Modifier : outils, élément sélectionné, vérification. */
import {
  EQUIPMENT_LABELS_FR,
  EquipmentTypeSchema,
  KIND_LABELS_FR,
  type Level,
  type EquipmentType,
} from "@reperage/plan-schema";
import {
  applyDoorScaleFromDetections,
  cancelDraft,
  rotateEntranceHeading,
  confirmAll,
  confirmSelected,
  deleteSelected,
  editCorners,
  finishDraft,
  focusNextToReview,
  isFreeTool,
  runOcr,
  updateSelected,
} from "../app/actions";
import {
  estimateScaleFromDoors,
  MIN_FREE_POINTS,
  reviewQueue,
  TOOL_LABELS_FR,
  type ToolId,
} from "../domain/editing";
import { usePlanStore } from "../store/planStore";
import { useUiStore } from "../store/uiStore";

const TOOLS: { id: ToolId; icon: string }[] = [
  { id: "select", icon: "☝" },
  { id: "wall", icon: "▬" },
  { id: "door", icon: "🚪" },
  { id: "emergencyExit", icon: "🟩" },
  { id: "equipment", icon: "🧯" },
  { id: "room", icon: "▢" },
  { id: "stair", icon: "☰" },
  { id: "route", icon: "➜" },
  { id: "label", icon: "T" },
  { id: "youAreHere", icon: "📍" },
];

export function EditPanel({
  level,
  stageSize,
}: {
  level: Level;
  stageSize: { width: number; height: number };
}) {
  const ui = useUiStore();
  const entrance = usePlanStore((s) =>
    s.building?.referenceEntrance?.levelId === level.id ? s.building.referenceEntrance : undefined,
  );
  const headingDeg =
    entrance?.heading === undefined
      ? null
      : ((Math.round((entrance.heading * 180) / Math.PI) % 360) + 360) % 360;
  const { past, future, undo, redo } = usePlanStore();
  const selected = level.elements.find((e) => e.id === ui.selectedId);
  const queue = reviewQueue(level.elements);
  const work = ui.work[level.id];
  const doorEstimate = estimateScaleFromDoors(level);
  const confirmDanger = (title: string, message: string, onConfirm: () => void) =>
    ui.set({
      dialog: {
        kind: "confirm",
        title,
        message,
        confirmLabel: "Supprimer",
        danger: true,
        onConfirm,
      },
    });

  return (
    <aside className="side">
      <section>
        <div className="grid2">
          <button className="btn" onClick={undo} disabled={past.length === 0} aria-label="Annuler">
            <span className="icon">↶</span> Annuler
          </button>
          <button
            className="btn"
            onClick={redo}
            disabled={future.length === 0}
            aria-label="Rétablir"
          >
            <span className="icon">↷</span> Rétablir
          </button>
        </div>
      </section>

      <section>
        <h3>Outils</h3>
        <div className="grid2">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              className={`btn small ${ui.tool === t.id ? "active" : ""}`}
              onClick={() => ui.setTool(t.id)}
              aria-pressed={ui.tool === t.id}
            >
              <span aria-hidden>{t.icon}</span> {TOOL_LABELS_FR[t.id]}
            </button>
          ))}
        </div>
        {ui.tool === "equipment" && (
          <select
            aria-label="Type d'équipement"
            value={ui.toolOptions.equipmentType}
            onChange={(e) =>
              ui.set({
                toolOptions: { ...ui.toolOptions, equipmentType: e.target.value as EquipmentType },
              })
            }
          >
            {EquipmentTypeSchema.options.map((t) => (
              <option key={t} value={t}>
                {EQUIPMENT_LABELS_FR[t]}
              </option>
            ))}
          </select>
        )}
        {(ui.tool === "door" || ui.tool === "calibrate" || ui.tool === "doorScale") &&
          ui.draft.length > 0 && (
            <button className="btn" onClick={cancelDraft}>
              Effacer les points
            </button>
          )}
        {isFreeTool(ui.tool) && (
          <div className="grid2">
            <button
              className="btn primary"
              onClick={finishDraft}
              disabled={ui.draft.length < (MIN_FREE_POINTS[ui.tool] ?? 2)}
            >
              Terminer
            </button>
            <button className="btn" onClick={cancelDraft} disabled={ui.draft.length === 0}>
              Effacer le tracé
            </button>
          </div>
        )}
      </section>

      <section>
        <h3>Échelle et orientation</h3>
        <button
          className={`btn ${ui.tool === "calibrate" ? "active" : ""}`}
          onClick={() => ui.setTool("calibrate")}
        >
          📏 Étalonner (2 points)
        </button>
        <button
          className={`btn ${ui.tool === "doorScale" ? "active" : ""}`}
          onClick={() => ui.setTool("doorScale")}
        >
          🚪 Échelle par porte (90 cm)
        </button>
        {doorEstimate && (
          <button
            className="btn small"
            onClick={() =>
              ui.set({
                dialog: {
                  kind: "confirm",
                  title: "Estimer l'échelle avec les portes ?",
                  message: `${doorEstimate.doorCount} porte(s) détectée(s)${doorEstimate.unverifiedCount ? `, dont ${doorEstimate.unverifiedCount} non vérifiée(s)` : ""}, largeur médiane ${Math.round(doorEstimate.medianPixels)} px, supposée de 90 cm : ${(doorEstimate.metersPerPixel * 100).toFixed(2)} cm/px (±${Math.round(doorEstimate.uncertainty * 100)} %). Confirmez au moins 3 vraies portes pour passer à ±10 %.`,
                  confirmLabel: "Appliquer",
                  onConfirm: applyDoorScaleFromDetections,
                },
              })
            }
          >
            Estimer avec les portes ({doorEstimate.doorCount}
            {doorEstimate.unverifiedCount ? `, ${doorEstimate.unverifiedCount} à vérifier` : ""})
          </button>
        )}
        <p className="muted" data-testid="scale-status">
          {level.scale.method === "provisional"
            ? "Échelle provisoire (non étalonnée)."
            : `${(level.scale.metersPerPixel * 100).toFixed(2)} cm/px — ${scaleMethodFr(level.scale.method)}, ±${Math.round(level.scale.uncertainty * 100)} %`}
        </p>
        <button
          className={`btn ${ui.tool === "entrance" ? "active" : ""}`}
          onClick={() => ui.setTool("entrance")}
        >
          🚒 Désigner l'entrée des secours
        </button>
        {entrance && (
          <div data-testid="entrance-heading">
            <p className="muted">
              Direction d'entrée (flèche orange) :{" "}
              {headingDeg === null ? "non définie" : `${headingDeg}° (0° = droite du plan)`}
            </p>
            <div className="grid2">
              <button
                className="btn small"
                onClick={() => rotateEntranceHeading(-Math.PI / 12)}
                aria-label="Tourner la direction d'entrée de 15° à gauche"
              >
                ⟲ 15°
              </button>
              <button
                className="btn small"
                onClick={() => rotateEntranceHeading(Math.PI / 12)}
                aria-label="Tourner la direction d'entrée de 15° à droite"
              >
                ⟳ 15°
              </button>
              <button className="btn small" onClick={() => rotateEntranceHeading(Math.PI)}>
                ↻ Demi-tour
              </button>
              <button
                className={`btn small ${ui.tool === "entranceHeading" ? "active" : ""}`}
                onClick={() => ui.setTool("entranceHeading")}
              >
                ➚ Pointer
              </button>
            </div>
          </div>
        )}
      </section>

      {selected && (
        <section aria-live="polite">
          <h3>Élément sélectionné</h3>
          <div>
            <strong>{KIND_LABELS_FR[selected.kind]}</strong>{" "}
            <span className="muted">
              —{" "}
              {selected.status === "auto"
                ? "détecté"
                : selected.status === "confirmed"
                  ? "confirmé"
                  : "manuel"}
              , confiance {Math.round(selected.confidence * 100)} %
            </span>
          </div>
          {selected.kind === "equipment" && (
            <select
              aria-label="Type d'équipement"
              value={selected.equipmentType}
              onChange={(e) => updateSelected({ equipmentType: e.target.value as EquipmentType })}
            >
              {EquipmentTypeSchema.options.map((t) => (
                <option key={t} value={t}>
                  {EQUIPMENT_LABELS_FR[t]}
                </option>
              ))}
            </select>
          )}
          {selected.kind === "room" && (
            <input
              aria-label="Nom de la pièce"
              defaultValue={selected.name ?? ""}
              key={selected.id}
              placeholder="Nom de la pièce"
              onBlur={(e) => updateSelected({ name: e.target.value })}
            />
          )}
          {selected.kind === "label" && (
            <input
              aria-label="Texte"
              defaultValue={selected.text}
              key={selected.id}
              onBlur={(e) => updateSelected({ text: e.target.value })}
            />
          )}
          <div className="grid2">
            <button className="btn" onClick={confirmSelected} disabled={selected.status !== "auto"}>
              ✔ Confirmer
            </button>
            <button
              className="btn danger"
              onClick={() =>
                confirmDanger(
                  "Supprimer l'élément ?",
                  `${KIND_LABELS_FR[selected.kind]} sera supprimé.`,
                  deleteSelected,
                )
              }
            >
              Supprimer
            </button>
          </div>
        </section>
      )}

      <section>
        <h3>Vérification ({queue.length} à vérifier)</h3>
        <button
          className="btn"
          onClick={() => focusNextToReview(queue, stageSize.width, stageSize.height)}
          disabled={queue.length === 0}
        >
          Élément suivant (confiance la plus faible)
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={ui.confidenceFilter !== null}
            onChange={(e) => ui.set({ confidenceFilter: e.target.checked ? 0.6 : null })}
          />
          N'afficher que les détections peu sûres
        </label>
        {ui.confidenceFilter !== null && (
          <label>
            Seuil : {Math.round(ui.confidenceFilter * 100)} %
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={ui.confidenceFilter}
              onChange={(e) => ui.set({ confidenceFilter: Number(e.target.value) })}
            />
          </label>
        )}
        <button
          className="btn"
          disabled={queue.length === 0}
          onClick={() =>
            ui.set({
              dialog: {
                kind: "confirm",
                title: "Tout confirmer ?",
                message: `${queue.length} détection(s) automatique(s) seront marquées comme vérifiées.`,
                confirmLabel: "Tout confirmer",
                onConfirm: confirmAll,
              },
            })
          }
        >
          Tout confirmer
        </button>
      </section>

      <section>
        <h3>Image</h3>
        <button className="btn" onClick={() => void editCorners()} disabled={!level.source}>
          Ajuster les coins / redresser
        </button>
        <button
          className="btn"
          onClick={() => ui.set({ dialog: { kind: "preprocess" } })}
          disabled={!level.source}
        >
          Prétraitements…
        </button>
        <button
          className="btn"
          onClick={() => void runOcr(level.id)}
          disabled={!work?.rectified || work.ocr === "running"}
        >
          {work?.ocr === "running" ? "Lecture du texte…" : "Relire le texte (OCR)"}
        </button>
      </section>
    </aside>
  );
}

function scaleMethodFr(m: string): string {
  return (
    {
      scaleBar: "barre d'échelle",
      dimension: "cote",
      manual: "étalonnage manuel",
      doorWidth: "estimation (largeur des portes)",
      provisional: "provisoire",
    }[m] ?? m
  );
}
