# Repérage pompiers — numérisation de plans de bâtiment

Projet de fin d'études (5 étudiants). Objectif à terme : une **carte interactive** où le
**chef d'agrès** suit ses équipes en temps réel dans un bâtiment en feu (positions IoT,
module développé en parallèle, hors périmètre ici).

Cette première brique transforme une **photo du plan d'évacuation** affiché au mur (ou
un fichier importé) en un **plan numérique structuré, éditable et à l'échelle**, que le
chef d'agrès corrige, valide puis consulte sur sa tablette — **entièrement hors ligne**,
sans API d'IA payante.

> Dépôt public : nos recherches peuvent servir à d'autres groupes qui travaillent pour
> les sapeurs-pompiers. Les contributions sont bienvenues (voir `CONTRIBUTING.md`).

## Ce qui marche aujourd'hui

| Étape                    | État                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrée                   | Photo (caméra), import JPG/PNG/WebP, PDF (choix de la page). HEIC seulement si le navigateur le décode (Safari).                                              |
| Redressement             | Détection automatique des 4 coins + ajustement manuel ; homographie enregistrée.                                                                              |
| Prétraitements           | Balance des blancs, reflets (inpainting), CLAHE, débruitage, netteté — activables, aperçu avant/après.                                                        |
| Détection (heuristiques) | Murs (morphologie), issues de secours et cheminements (vert), matériel incendie (rouge), « Vous êtes ici » (bleu), avec confiance.                            |
| Texte                    | OCR Tesseract (fra + eng) en arrière-plan, fusion des noms sur 2 lignes, rattachement aux pièces, **recherche** de pièce.                                     |
| Échelle                  | **Porte de 90 cm** (2 touchers, ±10 %), estimation par la médiane des portes détectées, étalonnage 2 points + distance ; méthode et incertitude enregistrées. |
| Orientation              | Entrée de référence → entrée des secours en bas ; rotation libre (2 doigts, Maj + molette, boutons).                                                          |
| Modes                    | **Modifier** (outils, annuler/rétablir, file « à vérifier »), **Valider** (version horodatée), **Consultation** (calques, sorties).                           |
| Stockage                 | IndexedDB (plans, photos, versions), sauvegarde automatique ; exports JSON, SVG, GeoJSON, annotation.                                                         |
| Évaluation               | CLI moteur sur `plans/` + rapport Markdown Python (`ml/eval`).                                                                                                |

Mesures sur un PC portable (Chrome) : **photo → premier plan affiché en 2 à 2,5 s**
(objectif < 10 s), OCR ensuite en arrière-plan (≈ 6 s). La photo de 16 Mpx `plans/R.jpg`
est traitée en ≈ 3,5 s sous Node.

## Démarrage

Prérequis : Node ≥ 20 (pnpm via corepack), Python 3.11 + [uv](https://docs.astral.sh/uv/) pour `ml/`.

```bash
corepack enable          # active pnpm (version épinglée dans package.json)
pnpm install
pnpm dev                 # http://localhost:5173 (copie aussi les ressources OCR hors ligne)
```

Autres commandes :

```bash
pnpm test                # tests TS (schéma, moteur dont non-régression sur plans/, domaine de l'app)
pnpm lint && pnpm typecheck && pnpm format:check
pnpm build && pnpm --filter @reperage/tablet preview   # version PWA (service worker, hors ligne)
pnpm engine:run          # pipeline sur plans/ → data/predictions/ (ajouter --ocr pour l'OCR)
pnpm eval                # prédictions + rapport ml/eval/reports/latest.md
cd ml && python -m uv run pytest
```

## Script de démo (≈ 5 min, sur ordinateur, souris = doigt)

1. `pnpm build && pnpm --filter @reperage/tablet preview`, ouvrir `http://localhost:4173`.
2. **Nouveau plan** → « Bureaux Saint-Loubès ». **Importer un fichier** →
   `plans/plan-evacuation-incendie-2.jpg`. Le plan s'affiche en ≈ 2 s ; le message indique
   le temps réel. Bouton **⏱ Temps** : détail de chaque étape.
3. Les coins n'ont pas été trouvés (plexiglas sans bord net) : **Ajuster les coins**, placer
   les 4 poignées autour du **dessin du plan** (sans le panneau de consignes) →
   **Redresser et analyser**. Les faux murs de la légende disparaissent.
4. **Vérification** : « Élément suivant » parcourt les détections les moins sûres ;
   corriger le type d'un équipement rouge (« Extincteur »), supprimer un faux positif
   (confirmation demandée), **Annuler / Rétablir**.
5. **Échelle par porte** : toucher les deux montants d'une porte, garder 0,90 m (ou
   **Étalonner** : deux extrémités d'un mur connu + distance).
6. **Entrée des secours** : toucher l'issue → le plan pivote, entrée en bas.
7. **Valider** → mode **Consultation** : rechercher « bureau », mettre en évidence les
   sorties, masquer des calques, photo de fond + opacité, rotation libre puis ⌂.
8. **Plus → Historique des versions**, **Exporter SVG / GeoJSON**.
9. Deuxième plan pour la robustesse : `plans/R.jpg` (16 Mpx, reflets, 31 issues, 55
   pictogrammes rouges) puis recherche d'un numéro de chambre sur
   `Building-graphics-…-08.jpg` (« 2106 »).

## Organisation du dépôt

```
apps/tablet/            PWA React (UI uniquement : écrans, composants ; logique dans src/app, src/domain)
packages/plan-schema/   Format de données : Zod → types TS + JSON Schema versionné, validation, exports
packages/plan-engine/   Pipeline OpenCV.js en Web Worker, OCR, PlanSource ; CLI d'évaluation
ml/                     Python : évaluation (métriques, rapport), plus tard générateur synthétique et modèles
plans/                  Photos réelles (NE JAMAIS modifier ni déplacer)
data/annotations/       Vérités terrain (export « annotation » de l'éditeur)
docs/                   ADR, format de données, légende des classes
```

Interfaces entre modules : l'UI ne connaît que l'API du `plan-engine`
(`@reperage/plan-engine/browser`) et les types de `@reperage/plan-schema`.

## Limites connues (voir `docs/adr/`)

- Détection 100 % heuristique : bonne sur les plans NF X 08-070 « propres », bruitée sur les
  panneaux de consignes (d'où le placement des coins sur le dessin seul), murs en aplats
  gris mal gérés, portes et escaliers non détectés automatiquement.
- Le matériel rouge est classé « à préciser » (pas encore de reconnaissance de pictogramme).
- Échelle : pas de lecture automatique de barre d'échelle ; l'échelle « porte » suppose une
  porte de 90 cm (portes réelles de 73 à 93 cm : ±10 % environ).
- Seules 3 à 4 des 7 photos de `plans/` sont exploitables (2 vignettes web de 300 px).
- PWA testée sur Chrome/Edge desktop ; à valider sur iPadOS (mémoire WASM, stockage).

## Licence

Code sous licence MIT. Dépendances sous licences permissives (MIT, Apache-2.0, BSD) ;
voir `docs/adr/0004-detection-heuristique-avant-ml.md` pour les modèles et jeux de données.
