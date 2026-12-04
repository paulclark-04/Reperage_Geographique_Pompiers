/**
 * Chemin « station » de bout en bout : la fausse station (`pnpm station:sim`, serveur `ws`)
 * pousse des messages JSON ; la tablette (WebSocketSource dans Chromium) les affiche.
 * Capture : docs/demo/suivi-station.png.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ROOT, capture } from "./helpers";

const PORT = 18_765;
let station: ChildProcess | null = null;

test.beforeAll(async () => {
  station = spawn(
    "pnpm",
    [
      "exec",
      "tsx",
      "scripts/station-sim.ts",
      "--port",
      String(PORT),
      "--host",
      "127.0.0.1",
      "--scenario",
      "quatre-pompiers",
      "--rate",
      "2",
      "--wait",
      "--loop",
    ],
    { cwd: join(ROOT, "packages", "tracking"), stdio: "pipe" },
  );
  // Attendre que le serveur écoute (il affiche ses adresses).
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("station:sim n'a pas démarré")), 20_000);
    station!.stdout!.on("data", (d: Buffer) => {
      if (d.toString().includes(String(PORT))) {
        clearTimeout(t);
        resolve();
      }
    });
  });
});

test.afterAll(() => {
  station?.kill();
});

test("station simulée : 4 pompiers reçus en WebSocket", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Plan de démonstration/ }).click();
  await page.getByRole("button", { name: "Station", exact: true }).click();
  await page.locator("#station-url").fill(`ws://127.0.0.1:${PORT}`);
  await page.getByRole("button", { name: /Démarrer la réception/ }).click();
  await expect(page.getByTestId("source-status")).toContainText("Connecté", { timeout: 10_000 });
  await expect(page.locator('[data-testid^="device-row-"]')).toHaveCount(4, { timeout: 15_000 });
  await expect(page.getByTestId("station-link-warning")).toHaveCount(0);
  await page.waitForTimeout(2_000);
  await capture(page, "suivi-station");
});
