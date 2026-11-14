# ADR 0003 — Traitement d'image avec OpenCV.js dans un Web Worker

- Statut : accepté
- Date : 2026-11-15

## Contexte

Le traitement (redressement, prétraitements, détection) doit tourner sur l'appareil, sans
réseau, sans bloquer l'interface, en moins de 10 s.

## Décision

- **OpenCV.js 4.10** via `@techstark/opencv-js` (Apache-2.0, WASM embarqué ~10 Mo).
- Exécution dans un **Web Worker module**, piloté par **Comlink** ; l'API (`PlanEngineApi`)
  ne transporte que des `RasterImage` (RGBA) et des éléments `plan-schema`.
- Étapes = fonctions pures `(cv, image, options)` dans `packages/plan-engine/src/steps`,
  chronométrées par `StepTimer` ; le même code tourne sous Node (CLI d'évaluation, tests de
  non-régression sur `plans/`).
- Résolutions : image de travail ≤ 3000 px (détection des coins), image redressée ≤ 2000 px
  (analyse). Mesuré : 2 à 2,5 s photo → plan dans Chrome, 3,5 s pour la photo de 16 Mpx sous Node.

## Pièges documentés

- Le module Emscripten est « thenable » : `await import()` boucle à l'infini. Navigateur :
  import statique dans `cv/opencv-box.ts` ; Node/vitest : `require` via `src/node.ts`.
- Chaque `cv.Mat` doit être libéré (`withMats`).
- Ne jamais ajouter de propriété au proxy Comlink (DataCloneError) : on expose un objet qui délègue.

## Alternatives écartées

- Traitement côté serveur : contraire à l'exigence hors ligne.
- Canvas 2D pur JS : trop lent et trop de code (homographie, morphologie, contours).
- Build OpenCV.js sur mesure (plus petit) : à envisager plus tard pour iPad.
