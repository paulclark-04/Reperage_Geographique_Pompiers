# Rapport d'évaluation — 2026-11-15 00:58

- Date : 2026-11-15 00:58
- Version(s) du moteur : 0.1.0
- Outil d'évaluation : reperage-ml 0.1.0
- Prédictions : `data/predictions` (7 fichier(s))
- Annotations : `data/annotations` (0 image(s) avec vérité terrain)
- Tolérance points : 0.015 × diagonale de l'image redressée ; tolérance murs : 3 px

> Aucune vérité terrain disponible : seuls les temps et les comptages sont rapportés.

## Résumé par image

| Image | Vérité terrain | Éléments préd. | Éléments VT | Issues de secours P/R/F1 | Portes P/R/F1 | Matériel P/R/F1 | Vous êtes ici P/R/F1 | Escaliers P/R/F1 | Ascenseurs P/R/F1 | Murs P/R | Cheminements IoU | OCR P/R | Erreur échelle | Erreur coins (px) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Building-graphics-Signaletique-Securite-Plan-Secours-08 | pas de vérité terrain | 242 | — | — | — | — | — | — | — | — | — | — | — | — |
| OIP | pas de vérité terrain | 166 | — | — | — | — | — | — | — | — | — | — | — | — |
| plan-evacuation-300x170 | pas de vérité terrain | 69 | — | — | — | — | — | — | — | — | — | — | — | — |
| plan-evacuation-incendie-2 | pas de vérité terrain | 217 | — | — | — | — | — | — | — | — | — | — | — | — |
| plan-issue-de-secours | pas de vérité terrain | 163 | — | — | — | — | — | — | — | — | — | — | — | — |
| plan_de_secours_1 | pas de vérité terrain | 103 | — | — | — | — | — | — | — | — | — | — | — | — |
| R | pas de vérité terrain | 437 | — | — | — | — | — | — | — | — | — | — | — | — |

## Comptages par classe (prédits / vérité terrain)

| Image | Murs | Pièces | Portes | Issues de secours | Cheminements | Escaliers | Ascenseurs | Matériel | Textes | Vous êtes ici |
|---|---|---|---|---|---|---|---|---|---|---|
| Building-graphics-Signaletique-Securite-Plan-Secours-08 | 180 / — | 0 / — | 0 / — | 10 / — | 6 / — | 0 / — | 0 / — | 0 / — | 45 / — | 1 / — |
| OIP | 151 / — | 0 / — | 0 / — | 1 / — | 4 / — | 0 / — | 0 / — | 6 / — | 4 / — | 0 / — |
| plan-evacuation-300x170 | 63 / — | 0 / — | 0 / — | 0 / — | 1 / — | 0 / — | 0 / — | 2 / — | 2 / — | 1 / — |
| plan-evacuation-incendie-2 | 185 / — | 0 / — | 0 / — | 4 / — | 3 / — | 0 / — | 0 / — | 10 / — | 14 / — | 1 / — |
| plan-issue-de-secours | 136 / — | 0 / — | 0 / — | 5 / — | 2 / — | 0 / — | 0 / — | 9 / — | 10 / — | 1 / — |
| plan_de_secours_1 | 90 / — | 0 / — | 0 / — | 5 / — | 1 / — | 0 / — | 0 / — | 5 / — | 2 / — | 0 / — |
| R | 309 / — | 0 / — | 0 / — | 31 / — | 12 / — | 0 / — | 0 / — | 55 / — | 29 / — | 1 / — |

## Temps de traitement (ms)

Objectif : ≤ 10 000 ms par image ; maximum : 60 000 ms.

| Image | decode | downscale | corners | rectify | whiteBalance | clahe | walls | colors | ocr-init | ocr | Total | Statut |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Building-graphics-Signaletique-Securite-Plan-Secours-08 | 30.6 | 0.1 | 150.4 | 69.7 | 21.8 | 286.9 | 269.4 | 139.4 | 933.3 | 5231.4 | 7133.0 | OK |
| OIP | 15.9 | 0.0 | 14.1 | 7.5 | 11.1 | 7.3 | 43.8 | 20.9 | 849.9 | 1331.5 | 2302.0 | OK |
| plan-evacuation-300x170 | 11.6 | 0.0 | 3.3 | 2.2 | 7.3 | 4.2 | 19.4 | 9.0 | 917.7 | 618.6 | 1593.3 | OK |
| plan-evacuation-incendie-2 | 30.2 | 0.0 | 64.5 | 66.2 | 41.4 | 60.7 | 177.1 | 129.1 | 885.4 | 5915.5 | 7370.1 | OK |
| plan-issue-de-secours | 19.1 | 0.0 | 38.9 | 15.6 | 14.9 | 18.0 | 67.9 | 51.6 | 870.0 | 5724.8 | 6820.8 | OK |
| plan_de_secours_1 | 17.5 | 0.0 | 13.1 | 8.1 | 8.6 | 7.2 | 19.4 | 15.9 | 887.3 | 1792.1 | 2769.2 | OK |
| R | 114.7 | 327.6 | 67.8 | 85.5 | 52.4 | 103.0 | 455.5 | 294.8 | 846.0 | 12601.0 | 14948.3 | **objectif dépassé** (> 10 s) |

Moyenne : 6133.8 ms ; max : 14948.3 ms ; au-delà de l'objectif : 1 ; au-delà du maximum : 0.
