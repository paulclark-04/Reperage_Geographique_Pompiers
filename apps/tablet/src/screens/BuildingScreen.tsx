/** Écran d'un bâtiment : niveaux, import, coins, édition ou consultation. */
import { useEffect, useMemo, useState } from "react";
import { levelsTopDown, syncReferenceEntrance } from "@reperage/plan-schema";
import {
  addLevel,
  closeBuilding,
  deleteLevel,
  enterEditMode,
  exportAnnotation,
  exportGeoJson,
  exportJson,
  exportRectifiedImage,
  exportSvg,
  renameBuilding,
  renameLevel,
  selectLevel,
  validatePlan,
} from "../app/actions";
import {
  confirmStop,
  enterTrackMode,
  exitTrackMode,
  resumeTrackingClock,
  stopTracking,
} from "../app/tracking";
import { unlockAudio } from "../services/alarm";
import { AlertBanner } from "../components/AlertBanner";
import { ConsultPanel } from "../components/ConsultPanel";
import { CornerEditor } from "../components/CornerEditor";
import { TimingsPanel } from "../components/Dialogs";
import { EditPanel } from "../components/EditPanel";
import { useElementSize } from "../components/hooks";
import { ImportPanel } from "../components/ImportPanel";
import { TrackPanel } from "../components/TrackPanel";
import { PlanCanvas } from "../components/PlanCanvas";
import { ViewControls } from "../components/ViewControls";
import { usePlanStore } from "../store/planStore";
import { useUiStore } from "../store/uiStore";

export function BuildingScreen() {
  const building = usePlanStore((s) => s.building)!;
  const ui = useUiStore();
  const [stageRef, stageSize] = useElementSize<HTMLDivElement>();
  const [showTimings, setShowTimings] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const level = building.levels.find((l) => l.id === ui.levelId) ?? building.levels[0];
  const work = level ? ui.work[level.id] : undefined;
  const ocrRunning = Object.values(ui.work).some((w) => w?.ocr === "running");
  // Position recalée sur la porte désignée si elle a été déplacée pendant l'édition.
  const synced = useMemo(() => syncReferenceEntrance(building).referenceEntrance, [building]);
  const entrance = synced && synced.levelId === level?.id ? synced : undefined;

  // Quitter l'écran arrête la réception des positions et l'alarme. L'horloge du Suivi suit
  // le mode (et survit au double montage de React StrictMode en développement).
  useEffect(() => stopTracking, []);
  useEffect(() => {
    if (ui.mode !== "track") return;
    resumeTrackingClock();
  }, [ui.mode]);

  // iPadOS suspend l'audio après une veille : chaque toucher en mode Suivi le relance.
  useEffect(() => {
    if (ui.mode !== "track") return;
    const wake = () => unlockAudio();
    window.addEventListener("pointerdown", wake);
    return () => window.removeEventListener("pointerdown", wake);
  }, [ui.mode]);

  // Raccourcis clavier (démo sur ordinateur).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      const st = useUiStore.getState();
      // En suivi, le plan est figé : pas d'annulation qui changerait le repère sous les pastilles.
      if (st.mode === "track") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) usePlanStore.getState().redo();
        else usePlanStore.getState().undo();
      } else if (e.key === "Escape") st.set({ draft: [], tool: "select", selectedId: null });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const prompt = (title: string, label: string, initial: string, onSubmit: (v: string) => void) =>
    ui.set({ dialog: { kind: "prompt", title, label, initial, onSubmit } });

  const stage = !level ? null : work?.stage === "corners" ? (
    <CornerEditor levelId={level.id} work={work} hasPlan={Boolean(level.source)} />
  ) : !level.source && level.elements.length === 0 ? (
    <ImportPanel levelLabel={level.label} />
  ) : (
    <div className="body">
      <div ref={stageRef} style={{ flex: 1, position: "relative", display: "flex", minWidth: 0 }}>
        <PlanCanvas level={level} entrance={entrance} />
        <ViewControls
          width={stageSize.width}
          height={stageSize.height}
          hasPhoto={Boolean(level.source)}
        />
        {work?.ocr === "running" && (
          <div className="hint" style={{ top: "auto", bottom: 12 }} role="status">
            <div className="spinner" /> Lecture du texte en cours…
          </div>
        )}
      </div>
      {ui.mode === "edit" ? (
        <EditPanel level={level} stageSize={stageSize} />
      ) : ui.mode === "track" ? (
        <TrackPanel building={building} stageSize={stageSize} />
      ) : (
        <ConsultPanel building={building} stageSize={stageSize} />
      )}
    </div>
  );

  return (
    <div className="screen">
      <header className="topbar">
        <button
          className="btn"
          onClick={() => confirmStop("Quitter le plan ?", "Quitter", closeBuilding)}
          aria-label="Retour à la liste des plans"
        >
          <span className="icon">‹</span>
        </button>
        <div
          className="title"
          onClick={() =>
            ui.mode === "edit" &&
            prompt(
              "Nom du bâtiment",
              "Nom",
              building.name,
              (v) => v.trim() && renameBuilding(v.trim()),
            )
          }
        >
          {building.name}
          <div className="muted" style={{ fontSize: 14, fontWeight: 400 }}>
            {building.metadata.version > 0
              ? `Version ${building.metadata.version}`
              : "Jamais validé"}{" "}
            · {building.metadata.status === "validated" ? "validé" : "brouillon"}
          </div>
        </div>
        <span className={`mode-badge ${ui.mode}`}>
          {ui.mode === "edit" ? "Modifier" : ui.mode === "track" ? "Suivi" : "Consultation"}
        </span>
        {ui.mode === "consult" && (
          <button className="btn primary" onClick={enterTrackMode}>
            📡 Suivi
          </button>
        )}
        {ui.mode === "track" ? (
          <button className="btn" onClick={exitTrackMode}>
            ✕ Quitter le suivi
          </button>
        ) : ui.mode === "edit" ? (
          <button
            className="btn primary"
            onClick={() => void validatePlan()}
            // La lecture du texte modifierait le plan après sa validation.
            disabled={!level?.source || ocrRunning}
            title={ocrRunning ? "Lecture du texte en cours…" : undefined}
          >
            ✔ Valider
          </button>
        ) : (
          <button className="btn" onClick={enterEditMode}>
            ✎ Modifier
          </button>
        )}
        <button
          className="btn"
          onClick={() => setShowTimings(true)}
          disabled={ui.timings.length === 0}
        >
          ⏱ Temps
        </button>
        <div style={{ position: "relative" }}>
          <button className="btn" onClick={() => setShowMenu(!showMenu)} aria-expanded={showMenu}>
            ⋯ Plus
          </button>
          {showMenu && (
            <div
              className="modal"
              style={{ position: "absolute", right: 0, top: 64, zIndex: 40, minWidth: 280 }}
              onClick={() => setShowMenu(false)}
            >
              <button
                className="btn"
                onClick={() => ui.set({ dialog: { kind: "versions" } })}
                disabled={ui.mode === "track"}
              >
                Historique des versions
              </button>
              <button className="btn" onClick={exportJson}>
                Exporter JSON (format natif)
              </button>
              <button
                className="btn"
                onClick={() => void exportRectifiedImage()}
                disabled={!level?.source?.rectifiedImageId}
              >
                Exporter l'image redressée
              </button>
              <button className="btn" onClick={exportSvg} disabled={!level}>
                Exporter SVG (niveau)
              </button>
              <button className="btn" onClick={exportGeoJson}>
                Exporter GeoJSON (repère local)
              </button>
              <button className="btn" onClick={exportAnnotation} disabled={!level?.source}>
                Exporter comme annotation (évaluation)
              </button>
              <button
                className="btn"
                onClick={() => {
                  const next = ui.theme === "dark" ? "light" : "dark";
                  try {
                    localStorage.setItem("theme", next);
                  } catch {
                    /* ignore */
                  }
                  ui.set({ theme: next });
                }}
              >
                Thème {ui.theme === "dark" ? "clair (plein soleil)" : "sombre (nuit)"}
              </button>
            </div>
          )}
        </div>
      </header>

      <nav className="levels" aria-label="Niveaux">
        {levelsTopDown(building).map((l) => (
          <button
            key={l.id}
            className={`btn ${l.id === level?.id ? "active" : ""}`}
            onClick={() => selectLevel(l.id)}
            onDoubleClick={() =>
              ui.mode === "edit" &&
              prompt(
                "Libellé du niveau",
                "Tel qu'écrit sur le plan (RDC, R+1…)",
                l.label,
                (v) => v.trim() && renameLevel(l.id, v.trim()),
              )
            }
            aria-current={l.id === level?.id}
          >
            {l.label}
          </button>
        ))}
        {ui.mode === "edit" && (
          <>
            <button
              className="btn"
              onClick={() =>
                prompt(
                  "Nouveau niveau",
                  "Libellé tel qu'écrit sur le plan (RDC, R+1, Niveau -1…)",
                  "",
                  (v) => v.trim() && addLevel(v.trim()),
                )
              }
            >
              ＋ Niveau
            </button>
            {level && (
              <button
                className="btn small"
                onClick={() =>
                  prompt(
                    "Libellé du niveau",
                    "Tel qu'écrit sur le plan",
                    level.label,
                    (v) => v.trim() && renameLevel(level.id, v.trim()),
                  )
                }
              >
                Renommer
              </button>
            )}
            {level && building.levels.length > 1 && (
              <button
                className="btn small danger"
                onClick={() =>
                  ui.set({
                    dialog: {
                      kind: "confirm",
                      title: `Supprimer le niveau « ${level.label} » ?`,
                      message: "Tous ses éléments seront supprimés (annulable avec « Annuler »).",
                      confirmLabel: "Supprimer",
                      danger: true,
                      onConfirm: () => deleteLevel(level.id),
                    },
                  })
                }
              >
                Supprimer
              </button>
            )}
          </>
        )}
      </nav>

      {ui.mode === "track" && <AlertBanner building={building} stageSize={stageSize} />}
      {stage}
      {showTimings && <TimingsPanel timings={ui.timings} onClose={() => setShowTimings(false)} />}
    </div>
  );
}
