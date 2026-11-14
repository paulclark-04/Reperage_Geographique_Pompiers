/** Contrôles flottants : zoom, rotation, orientation de référence, fond photo. */
import { orientToEntrance } from "../app/actions";
import { rotateAt, zoomAt } from "../domain/view";
import { useUiStore } from "../store/uiStore";

export function ViewControls({
  width,
  height,
  hasPhoto,
}: {
  width: number;
  height: number;
  hasPhoto: boolean;
}) {
  const ui = useUiStore();
  const c: [number, number] = [width / 2, height / 2];
  const step = Math.PI / 12;
  return (
    <>
      <div className="floating right">
        <button
          className="btn"
          aria-label="Zoomer"
          onClick={() => ui.set({ view: zoomAt(ui.view, 1.4, c) })}
        >
          <span className="icon">＋</span>
        </button>
        <button
          className="btn"
          aria-label="Dézoomer"
          onClick={() => ui.set({ view: zoomAt(ui.view, 1 / 1.4, c) })}
        >
          <span className="icon">－</span>
        </button>
        <button
          className="btn"
          aria-label="Tourner à gauche"
          onClick={() => ui.set({ view: rotateAt(ui.view, -step, c) })}
        >
          <span className="icon">⟲</span>
        </button>
        <button
          className="btn"
          aria-label="Tourner à droite"
          onClick={() => ui.set({ view: rotateAt(ui.view, step, c) })}
        >
          <span className="icon">⟳</span>
        </button>
        <button
          className="btn"
          aria-label="Revenir à l'orientation de référence"
          title="Orientation de référence (entrée des secours en bas)"
          onClick={() => orientToEntrance(width, height)}
        >
          <span className="icon">⌂</span>
        </button>
      </div>
      {hasPhoto && (
        <div
          className="floating left"
          style={{
            background: "var(--panel)",
            padding: 8,
            borderRadius: 12,
            border: "2px solid var(--border)",
            minWidth: 230,
          }}
        >
          <label className="check">
            <input
              type="checkbox"
              checked={ui.showBackground}
              onChange={(e) => ui.set({ showBackground: e.target.checked })}
            />
            Photo redressée
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={ui.showVector}
              onChange={(e) => ui.set({ showVector: e.target.checked })}
            />
            Plan vectorisé
          </label>
          {ui.showBackground && ui.showVector && (
            <label className="muted">
              Opacité photo {Math.round(ui.backgroundOpacity * 100)} %
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={ui.backgroundOpacity}
                onChange={(e) => ui.set({ backgroundOpacity: Number(e.target.value) })}
              />
            </label>
          )}
        </div>
      )}
    </>
  );
}
