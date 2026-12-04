/**
 * Export RETEX d'une session de suivi (PRD B6, EF-A6) : messages bruts + bilan calculé par la
 * même logique que l'affichage (alertes, pièces, pertes de liaison). Fonction pure.
 */
import type { Building, Point } from "@reperage/plan-schema";
import type { PositionMessage } from "@reperage/tracking";
import {
  EMPTY_TRACKING,
  LINK_LOST_MS,
  deviceRoom,
  floorLabel,
  reduceMessage,
  trackingReadiness,
  type AlertKind,
  type TrackingState,
} from "./tracking";

export const RETEX_FORMAT = "reperage-retex";
export const RETEX_FORMAT_VERSION = 1;

export type RetexSessionMeta = {
  id: string;
  sourceKind: "simulator" | "station";
  label: string;
  startedAt: number;
  endedAt?: number;
  acks: { at: number; deviceId: string }[];
};

export type RetexAlert = {
  deviceId: string;
  kind: AlertKind;
  at: string;
  /** Position (mètres, repère du plan) et pièce au déclenchement. */
  position: Point;
  room: string | null;
  floor: string;
  /** Premier acquittement après le déclenchement, s'il y en a eu un. */
  acknowledgedAfterS: number | null;
};

export type RetexDevice = {
  deviceId: string;
  messages: number;
  lostPackets: number;
  ignoredMessages: number;
  firstAt: string;
  lastAt: string;
  /** Plus long silence entre deux messages (s). */
  maxSilenceS: number;
  /** Silences de plus de 5 s (perte de liaison affichée). */
  linkLossEpisodes: number;
  lastPosition: { position: Point; room: string | null; floor: string };
  battery: { first: number; last: number };
};

export type RetexExport = {
  format: typeof RETEX_FORMAT;
  formatVersion: number;
  exportedAt: string;
  building: { id: string; name: string; version: number };
  referenceEntrance: Building["referenceEntrance"];
  session: {
    id: string;
    source: "simulator" | "station";
    label: string;
    startedAt: string;
    endedAt: string | null;
    durationS: number | null;
  };
  devices: RetexDevice[];
  alerts: RetexAlert[];
  acknowledgements: { at: string; deviceId: string }[];
  messages: PositionMessage[];
};

const iso = (ms: number) => new Date(ms).toISOString();
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

export function buildRetex(
  building: Building,
  session: RetexSessionMeta,
  messages: readonly PositionMessage[],
  now: Date = new Date(),
): RetexExport {
  const sorted = [...messages].sort((a, b) => a.receivedAt - b.receivedAt);
  const ready = trackingReadiness(building);
  const alerts: RetexAlert[] = [];
  let state: TrackingState = EMPTY_TRACKING;
  const entranceLevelId = ready.ok ? ready.entrance.levelId : "";

  if (ready.ok) {
    const ctx = { building, entrance: ready.entrance };
    for (const m of sorted) {
      const before = state.devices[m.deviceId]?.alert;
      state = reduceMessage(state, m, ctx);
      const d = state.devices[m.deviceId]!;
      const a = d.alert;
      // Nouvelle alerte, ou aggravation (immobile → détresse) dans le même épisode.
      if (a && (a.since !== before?.since || a.kind !== before?.kind)) {
        const room = deviceRoom(building, d, entranceLevelId);
        const ack = session.acks.find((k) => k.deviceId === m.deviceId && k.at >= a.since);
        alerts.push({
          deviceId: m.deviceId,
          kind: a.kind,
          at: iso(m.receivedAt),
          position: [round(a.position[0], 2), round(a.position[1], 2)],
          room: room ? (room.exact ? room.text : `près de ${room.text}`) : null,
          floor: floorLabel(building, a.levelId, a.floor, d.floorOffPlan),
          acknowledgedAfterS: ack ? round((ack.at - a.since) / 1000) : null,
        });
      }
    }
  }

  const byDevice = new Map<string, PositionMessage[]>();
  for (const m of sorted) byDevice.set(m.deviceId, [...(byDevice.get(m.deviceId) ?? []), m]);
  const devices: RetexDevice[] = [...byDevice.entries()].map(([deviceId, ms]) => {
    let maxGap = 0;
    let episodes = 0;
    for (let i = 1; i < ms.length; i++) {
      const gap = ms[i]!.receivedAt - ms[i - 1]!.receivedAt;
      maxGap = Math.max(maxGap, gap);
      if (gap > LINK_LOST_MS) episodes += 1;
    }
    const first = ms[0]!;
    const last = ms[ms.length - 1]!;
    const track = state.devices[deviceId];
    const room = track ? deviceRoom(building, track, entranceLevelId) : null;
    return {
      deviceId,
      messages: ms.length,
      lostPackets: track?.lost ?? 0,
      ignoredMessages: track?.ignored ?? 0,
      firstAt: iso(first.receivedAt),
      lastAt: iso(last.receivedAt),
      maxSilenceS: round(maxGap / 1000),
      linkLossEpisodes: episodes,
      lastPosition: {
        position: track ? [round(track.pose.m[0], 2), round(track.pose.m[1], 2)] : [0, 0],
        room: room ? (room.exact ? room.text : `près de ${room.text}`) : null,
        floor: track
          ? floorLabel(building, track.levelId, last.floor, track.floorOffPlan)
          : String(last.floor),
      },
      battery: { first: first.battery, last: last.battery },
    };
  });

  return {
    format: RETEX_FORMAT,
    formatVersion: RETEX_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    building: { id: building.id, name: building.name, version: building.metadata.version },
    referenceEntrance: building.referenceEntrance,
    session: {
      id: session.id,
      source: session.sourceKind,
      label: session.label,
      startedAt: iso(session.startedAt),
      endedAt: session.endedAt ? iso(session.endedAt) : null,
      durationS: session.endedAt ? round((session.endedAt - session.startedAt) / 1000) : null,
    },
    devices,
    alerts,
    acknowledgements: session.acks.map((a) => ({ at: iso(a.at), deviceId: a.deviceId })),
    messages: sorted,
  };
}
