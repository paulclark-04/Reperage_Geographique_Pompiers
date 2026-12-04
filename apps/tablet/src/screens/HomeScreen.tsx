/** Accueil : liste des plans enregistrés sur l'appareil. */
import { useEffect, useRef, useState } from "react";
import { importBuildingJson, newBuilding, openBuildingById } from "../app/actions";
import { openDemoBuilding } from "../app/tracking";
import { deleteBuilding, listBuildings, type BuildingRow } from "../services/db";
import { useUiStore } from "../store/uiStore";

export function HomeScreen() {
  const [rows, setRows] = useState<BuildingRow[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const ui = useUiStore();
  const refresh = () => void listBuildings().then(setRows);
  useEffect(refresh, []);

  const askNew = () =>
    ui.set({
      dialog: {
        kind: "prompt",
        title: "Nouveau plan",
        label: "Nom du bâtiment (ex. Lycée Léonard de Vinci)",
        onSubmit: (name) => void newBuilding(name),
      },
    });

  const askDelete = (r: BuildingRow) =>
    ui.set({
      dialog: {
        kind: "confirm",
        title: `Supprimer « ${r.name} » ?`,
        message:
          "Le plan, ses photos et toutes ses versions seront définitivement supprimés de cet appareil.",
        confirmLabel: "Supprimer définitivement",
        danger: true,
        onConfirm: () => void deleteBuilding(r.id).then(refresh),
      },
    });

  return (
    <div className="screen" style={{ overflow: "auto" }}>
      <header className="topbar">
        <div className="title">🚒 Repérage — plans de bâtiment</div>
        <span className="muted">Hors ligne · données sur l'appareil</span>
      </header>
      <main className="home">
        <div className="row">
          <button className="btn primary" onClick={askNew}>
            ＋ Nouveau plan
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Ouvrir un fichier .json
          </button>
          <button className="btn" onClick={() => void openDemoBuilding()}>
            📡 Plan de démonstration (suivi)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importBuildingJson(f);
            }}
          />
        </div>
        {rows.length === 0 && (
          <p className="muted">
            Aucun plan enregistré. Créez-en un, puis photographiez ou importez le plan d'évacuation.
          </p>
        )}
        {rows.map((r) => (
          <div key={r.id} className="card">
            <div className="grow">
              <strong style={{ fontSize: 20 }}>{r.name}</strong>
              <div className="muted">
                {r.data.levels.length} niveau(x) ·{" "}
                {r.data.metadata.status === "validated"
                  ? `validé (v${r.data.metadata.version})`
                  : "brouillon"}{" "}
                · modifié le {new Date(r.updatedAt).toLocaleString("fr-FR")}
              </div>
            </div>
            <button className="btn primary" onClick={() => void openBuildingById(r.id)}>
              Ouvrir
            </button>
            <button
              className="btn danger"
              onClick={() => askDelete(r)}
              aria-label={`Supprimer ${r.name}`}
            >
              Supprimer
            </button>
          </div>
        ))}
      </main>
    </div>
  );
}
