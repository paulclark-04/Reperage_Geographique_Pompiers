/**
 * Copie les ressources OCR (Tesseract.js) dans public/vendor pour un
 * fonctionnement 100 % hors ligne (précachées par le service worker).
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "public", "vendor", "tesseract");
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));

mkdirSync(join(out, "core"), { recursive: true });
mkdirSync(join(out, "lang"), { recursive: true });

const copy = (from, to) => {
  if (!existsSync(to)) cpSync(from, to);
};
copy(join(pkgDir("tesseract.js"), "dist", "worker.min.js"), join(out, "worker.min.js"));
for (const f of ["tesseract-core-simd-lstm.wasm.js", "tesseract-core-lstm.wasm.js"]) {
  copy(join(pkgDir("tesseract.js-core"), f), join(out, "core", f));
}
for (const lang of ["fra", "eng"]) {
  copy(
    join(pkgDir(`@tesseract.js-data/${lang}`), "4.0.0_best_int", `${lang}.traineddata.gz`),
    join(out, "lang", `${lang}.traineddata.gz`),
  );
}
console.log("Ressources OCR copiées dans public/vendor/tesseract");
