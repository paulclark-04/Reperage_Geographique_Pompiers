/**
 * Enveloppe d'import d'OpenCV.js. Le module Emscripten exporte `then` : un
 * `import()` direct se résoudrait en boucle infinie (l'espace de noms est
 * « thenable »). On l'importe statiquement ici et on l'expose dans un objet
 * sans `then`, que `loadOpenCv()` charge dynamiquement.
 */
import cvModule from "@techstark/opencv-js";

export const box: { cv: unknown } = { cv: cvModule };
