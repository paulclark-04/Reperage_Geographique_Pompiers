import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getScenario, simulate, type PositionMessage } from "@reperage/tracking";
import { createDemoBuilding } from "../src/domain/demoBuilding";
import { RETEX_FORMAT, buildRetex } from "../src/domain/retex";
import * as journal from "../src/services/trackingLog";

const T0 = Date.UTC(2026, 11, 4, 10, 0, 0);

function messagesOf(id: string, rateHz = 2): PositionMessage[] {
  return simulate(getScenario(id)!, { rateHz, noiseM: 0, packetLoss: 0 }).map((e) => ({
    ...e.message,
    receivedAt: T0 + e.atMs,
  }));
}

describe("export RETEX (B6)", () => {
  const b = createDemoBuilding(new Date(T0));

  it("couloir + porte + détresse : une alerte dans l'Open space, acquittée, messages bruts", () => {
    const msgs = messagesOf("couloir-porte-detresse");
    const firstDistress = msgs.find((m) => m.status === "distress")!;
    const retex = buildRetex(
      b,
      {
        id: "s1",
        sourceKind: "simulator",
        label: "essai",
        startedAt: T0,
        endedAt: T0 + 60_000,
        acks: [{ at: firstDistress.receivedAt + 4_200, deviceId: "1" }],
      },
      [...msgs].reverse(), // l'ordre d'entrée ne compte pas
      new Date(T0 + 70_000),
    );
    expect(retex.format).toBe(RETEX_FORMAT);
    expect(retex.building).toMatchObject({ id: "demo-suivi", version: 1 });
    expect(retex.session.durationS).toBe(60);
    expect(retex.alerts).toEqual([
      expect.objectContaining({
        deviceId: "1",
        kind: "distress",
        room: "Open space",
        floor: "RDC",
        acknowledgedAfterS: 4.2,
        at: new Date(firstDistress.receivedAt).toISOString(),
      }),
    ]);
    expect(retex.devices).toHaveLength(1);
    expect(retex.devices[0]).toMatchObject({
      deviceId: "1",
      messages: msgs.length,
      lostPackets: 0,
      linkLossEpisodes: 0,
      lastPosition: { room: "Open space", floor: "RDC" },
    });
    expect(retex.messages).toHaveLength(msgs.length);
    expect(retex.messages[0]!.receivedAt).toBe(msgs[0]!.receivedAt);
  });

  it("perte de liaison au milieu d'une session : épisode compté, silence max mesuré", () => {
    const msgs = messagesOf("quatre-pompiers", 1).filter(
      // Trou de 8 s dans les messages du pompier 2.
      (m) => !(m.deviceId === "2" && m.receivedAt > T0 + 10_000 && m.receivedAt < T0 + 18_000),
    );
    const retex = buildRetex(
      b,
      { id: "s", sourceKind: "station", label: "ws", startedAt: T0, acks: [] },
      msgs,
    );
    const d2 = retex.devices.find((d) => d.deviceId === "2")!;
    expect(d2.linkLossEpisodes).toBe(1);
    expect(d2.maxSilenceS).toBeGreaterThanOrEqual(8);
    expect(retex.session.endedAt).toBeNull();
    expect(retex.devices).toHaveLength(4);
  });
});

describe("journal IndexedDB", () => {
  afterEach(() => vi.useRealTimers());

  it("enregistre par lots, se relit dans l'ordre, se supprime", async () => {
    const id = await journal.startRecording({
      buildingId: "b1",
      buildingName: "Test",
      buildingVersion: 1,
      sourceKind: "simulator",
      label: "essai",
    });
    const msgs = messagesOf("couloir-porte-detresse").slice(0, 25);
    msgs.forEach((m) => journal.record(m));
    journal.recordAck("1");
    await journal.stopRecording();
    const rows = await journal.listSessions("b1");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id, messageCount: 25, label: "essai" });
    expect(rows[0]!.endedAt).toBeGreaterThanOrEqual(rows[0]!.startedAt);
    expect(rows[0]!.acks).toHaveLength(1);
    const loaded = (await journal.loadSession(id))!;
    expect(loaded.messages.map((m) => m.seq)).toEqual(msgs.map((m) => m.seq));
    await journal.deleteSession(id);
    expect(await journal.listSessions("b1")).toHaveLength(0);
    expect(await journal.loadSession(id)).toBeNull();
  });
});
