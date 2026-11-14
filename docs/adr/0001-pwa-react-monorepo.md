# ADR 0001 — PWA React + TypeScript dans un monorepo pnpm

- Statut : accepté
- Date : 2026-11-15

## Contexte

La tablette cible est inconnue (iPadOS, Android ou Windows). Tout doit fonctionner hors
ligne. Cinq développeurs travaillent en parallèle ; la démo intermédiaire se fait sur
ordinateur (souris = doigt).

## Décision

- **PWA** React 19 + TypeScript strict + Vite 7, `vite-plugin-pwa` (Workbox) qui précache
  tout : JS, WASM OpenCV (~10 Mo), worker pdf.js, ressources Tesseract (~12 Mo). Total
  précaché ≈ 23 Mo, chargé une fois.
- **Monorepo pnpm** : `apps/tablet`, `packages/plan-schema`, `packages/plan-engine`, `ml/`
  (Python, uv). Les paquets TS sont consommés en source (pas d'étape de build interne).
- État : **zustand** (léger, testable hors React) ; gestes : **@use-gesture/react** ;
  stockage : **Dexie** (IndexedDB).
- Versions épinglées sur des majeures éprouvées (Vite 7, TS 5.9, Vitest 3, ESLint 9) plutôt
  que les toutes dernières, pour limiter les risques avant la démo.

## Alternatives écartées

- Application native (Swift/Kotlin) : trois bases de code, impossible dans les délais.
- Flutter / React Native : OpenCV et OCR hors ligne plus complexes à intégrer ; la PWA
  pourra être emballée avec **Capacitor** si un accès natif devient nécessaire.

## Conséquences

- iPadOS : stockage persistant à demander (`navigator.storage.persist()`), mémoire WASM
  limitée (images réduites à 3000 px de côté pour le travail, 2000 px pour l'analyse).
- La caméra et le service worker exigent HTTPS (ou `localhost`) : démo en local pour
  l'instant, hébergement HTTPS (GitHub Pages) plus tard.
