/**
 * Journal du suivi en direct (PRD B6, EF-A6 « Could ») : chaque message reçu est enregistré
 * dans IndexedDB, par lots d'une seconde, pour être rejoué ou exporté en RETEX.
 * Hors ligne, sur l'appareil uniquement.
 */
import { newId } from "@reperage/plan-schema";
import type { PositionMessage } from "@reperage/tracking";
import { db, type TrackingSessionRow } from "./db";

const FLUSH_MS = 1000;

let session: TrackingSessionRow | null = null;
let buffer: PositionMessage[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
let writing: Promise<void> = Promise.resolve();

async function flush(): Promise<void> {
  const s = session;
  if (!s) return;
  const batch = buffer;
  buffer = [];
  s.messageCount += batch.length;
  const row = { ...s, acks: [...s.acks] };
  writing = writing
    .then(() =>
      db.transaction("rw", db.trackingSessions, db.trackingMessages, async () => {
        if (batch.length)
          await db.trackingMessages.bulkAdd(batch.map((m) => ({ sessionId: s.id, m })));
        await db.trackingSessions.put(row);
      }),
    )
    .catch((e) => console.warn("Journal du suivi : écriture impossible", e));
  await writing;
}

/** Ouvre une session d'enregistrement (la précédente est close). */
export async function startRecording(
  meta: Omit<TrackingSessionRow, "id" | "startedAt" | "messageCount" | "acks" | "endedAt">,
): Promise<string> {
  await stopRecording();
  session = { ...meta, id: newId(), startedAt: Date.now(), messageCount: 0, acks: [] };
  await flush();
  timer = setInterval(() => void flush(), FLUSH_MS);
  return session.id;
}

export function record(m: PositionMessage): void {
  if (session) buffer.push(m);
}

export function recordAck(deviceId: string): void {
  session?.acks.push({ at: Date.now(), deviceId });
}

export async function stopRecording(): Promise<void> {
  if (!session) return;
  if (timer) clearInterval(timer);
  timer = null;
  session.endedAt = Date.now();
  await flush();
  session = null;
}

export async function listSessions(buildingId: string): Promise<TrackingSessionRow[]> {
  const rows = await db.trackingSessions.where("buildingId").equals(buildingId).toArray();
  return rows.sort((a, b) => b.startedAt - a.startedAt);
}

export async function loadSession(
  id: string,
): Promise<{ session: TrackingSessionRow; messages: PositionMessage[] } | null> {
  await writing;
  const s = await db.trackingSessions.get(id);
  if (!s) return null;
  const rows = await db.trackingMessages.where("sessionId").equals(id).sortBy("id");
  return { session: s, messages: rows.map((r) => r.m) };
}

export async function deleteSession(id: string): Promise<void> {
  await db.transaction("rw", db.trackingSessions, db.trackingMessages, async () => {
    await db.trackingSessions.delete(id);
    await db.trackingMessages.where("sessionId").equals(id).delete();
  });
}
