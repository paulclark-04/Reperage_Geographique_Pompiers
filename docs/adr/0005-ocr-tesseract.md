# ADR 0005 — OCR hors ligne avec Tesseract.js (PSM 11, image brute)

- Statut : accepté
- Date : 2026-11-15

## Contexte

Lire les noms et numéros de pièces pour la recherche (« victime coincée dans le bureau »)
et le libellé du niveau, sans réseau.

## Décision

- **Tesseract.js 6** avec les modèles `fra` + `eng` (`4.0.0_best_int`, ~3 Mo chacun),
  copiés dans `public/vendor/tesseract` (`scripts/copy-vendor.mjs`) et précachés.
- Mode de segmentation **PSM 11 (texte épars)** : sur `plan-evacuation-incendie-2.jpg`,
  4 étiquettes utiles en mode document contre 13 à 14 en PSM 11.
- OCR sur l'image redressée **brute**, agrandie ×2 si < 2400 px : le CLAHE fait chuter la
  lecture (6 étiquettes contre 14, mesuré).
- Post-traitement : filtrage par confiance, suppression des fragments courts sans chiffre,
  fusion des noms écrits sur deux lignes (≤ 4 mots), rattachement à la pièce qui contient
  l'étiquette, détection du libellé de niveau (RDC, R+1, 1er étage…).
- Lancé **après** l'affichage du premier plan (≈ 6 s) pour tenir l'objectif < 10 s.

## Alternatives écartées

- PaddleOCR / docTR en ONNX : meilleurs sur le texte de scène, mais modèles plus lourds et
  intégration plus longue ; à réévaluer avec le rapport `ml/eval`.
- API cloud : interdit (hors ligne, gratuité).
