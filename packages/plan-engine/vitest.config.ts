import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // OpenCV.js (WASM) est volumineux : un seul processus pour les tests.
    pool: "threads",
    poolOptions: { threads: { singleThread: true } },
  },
});
