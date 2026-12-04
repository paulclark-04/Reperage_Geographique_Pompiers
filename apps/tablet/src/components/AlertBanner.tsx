/**
 * Bandeau rouge des alertes (B5, EF-A3) : détresse ou immobilité, en haut de l'écran, avec
 * la pièce et l'étage de la dernière position connue. Acquittement par un toucher.
 */
import type { Building } from "@reperage/plan-schema";
import { acknowledge, follow } from "../app/tracking";
import { activeAlerts, formatAge, roomAt } from "../domain/tracking";
import { useTrackingStore } from "../store/trackingStore";

const KIND_FR = { distress: "DÉTRESSE", immobile: "HOMME À TERRE (immobile)" } as const;

export function AlertBanner({
  building,
  stageSize,
}: {
  building: Building;
  stageSize: { width: number; height: number };
}) {
  const state = useTrackingStore((s) => s.state);
  const now = useTrackingStore((s) => s.now);
  const alerts = activeAlerts(state);
  if (alerts.length === 0) return null;
  return (
    <div className="alert-stack" role="alert" aria-live="assertive">
      {alerts.map((d) => {
        const a = d.alert!;
        const level = building.levels.find((l) => l.id === a.levelId);
        const room = level ? roomAt(level, a.position) : null;
        return (
          <div
            key={d.deviceId}
            className={`alert-banner ${a.kind}`}
            data-testid={`alert-${d.deviceId}`}
            data-since={a.since}
            data-kind={a.kind}
          >
            <span className="alert-icon" aria-hidden>
              🚨
            </span>
            <span className="grow">
              <strong>
                {KIND_FR[a.kind]} — Pompier {d.deviceId}
              </strong>
              <span style={{ display: "block" }}>
                {room ? (room.exact ? room.text : `près de ${room.text}`) : "Pièce inconnue"}
                {level ? ` · ${level.label}` : ""} · depuis {formatAge(Math.max(0, now - a.since))}
                {a.cleared ? " · statut revenu à normal" : ""}
              </span>
            </span>
            <button className="btn" onClick={() => follow(d.deviceId, stageSize)}>
              Voir
            </button>
            <button className="btn alert-ack" onClick={() => acknowledge(d.deviceId)}>
              Acquitter
            </button>
          </div>
        );
      })}
    </div>
  );
}
