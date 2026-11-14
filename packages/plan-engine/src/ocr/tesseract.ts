/**
 * OCR via Tesseract.js (Apache-2.0), 100 % hors ligne : les chemins du worker,
 * du cœur WASM et des modèles de langue pointent vers des fichiers locaux
 * (copiés dans apps/tablet/public/vendor par `pnpm copy-vendor`).
 *
 * Tesseract.js gère son propre Web Worker : l'appel ne bloque pas l'interface.
 */
import { createWorker, PSM, type Worker as TesseractWorker } from "tesseract.js";
import { StepTimer } from "../timing";
import type { OcrLine, OcrResult } from "../types";

export type OcrConfig = {
  /** Langues Tesseract, ex. "fra+eng". */
  langs?: string;
  workerPath?: string;
  corePath?: string;
  langPath?: string;
  /** Les modèles sont-ils compressés (.traineddata.gz) ? */
  gzip?: boolean;
};

/** Image acceptée par Tesseract.js (canvas, Blob, Buffer, URL…). */
export type OcrImage = Parameters<TesseractWorker["recognize"]>[0];

export class OcrEngine {
  private worker: TesseractWorker | null = null;
  private loading: Promise<TesseractWorker> | null = null;

  constructor(private readonly config: OcrConfig = {}) {}

  private load(): Promise<TesseractWorker> {
    if (!this.loading) {
      const { langs = "fra+eng", workerPath, corePath, langPath, gzip = true } = this.config;
      this.loading = createWorker(langs.split("+"), 1, {
        ...(workerPath ? { workerPath } : {}),
        ...(corePath ? { corePath } : {}),
        ...(langPath ? { langPath } : {}),
        gzip,
        cacheMethod: "none",
        logger: () => {},
      }).then(async (w) => {
        // PSM 11 « texte épars » : adapté aux plans (étiquettes dispersées),
        // bien meilleur que la segmentation « document » par défaut.
        await w.setParameters({
          tessedit_pageseg_mode: PSM.SPARSE_TEXT,
          preserve_interword_spaces: "1",
        });
        this.worker = w;
        return w;
      });
    }
    return this.loading;
  }

  async recognize(image: OcrImage): Promise<OcrResult> {
    const timer = new StepTimer();
    const worker = await timer.measureAsync("ocr-init", () => this.load());
    const res = await timer.measureAsync("ocr", () =>
      worker.recognize(image, {}, { blocks: true, text: false }),
    );
    const lines: OcrLine[] = [];
    for (const block of res.data.blocks ?? []) {
      for (const para of block.paragraphs) {
        for (const line of para.lines) {
          lines.push({ text: line.text.trim(), confidence: line.confidence, bbox: line.bbox });
        }
      }
    }
    return { lines, timings: timer.timings };
  }

  async terminate(): Promise<void> {
    await this.worker?.terminate();
    this.worker = null;
    this.loading = null;
  }
}
