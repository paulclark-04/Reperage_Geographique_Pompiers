/** Import d'un plan pour le niveau courant : caméra, image ou PDF. */
import { useRef } from "react";
import { importFile } from "../app/actions";

export function ImportPanel({ levelLabel }: { levelLabel: string }) {
  const camera = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const onFile = (f: File | undefined, auto: boolean) => f && void importFile(f, auto);
  return (
    <div className="stage" style={{ background: "var(--bg)", overflow: "auto" }}>
      <div className="import-zone">
        <h2>Niveau « {levelLabel} » : ajouter le plan</h2>
        <p className="muted">
          Photographiez le plan d'évacuation affiché au mur, ou importez une image (JPG, PNG, WebP)
          ou un PDF. Tout le traitement se fait sur l'appareil, sans réseau.
        </p>
        <button
          className="btn primary"
          style={{ minWidth: 280 }}
          onClick={() => camera.current?.click()}
        >
          <span className="icon">📷</span> Prendre une photo
        </button>
        <button className="btn" style={{ minWidth: 280 }} onClick={() => file.current?.click()}>
          <span className="icon">📂</span> Importer un fichier
        </button>
        <p className="muted">
          Le plan est redressé et analysé automatiquement ; vous pourrez ensuite ajuster les coins
          et corriger.
        </p>
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => onFile(e.target.files?.[0], true)}
        />
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf,.heic"
          hidden
          onChange={(e) => onFile(e.target.files?.[0], true)}
        />
      </div>
    </div>
  );
}
