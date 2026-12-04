# Format de données `plan-schema` v0.1.0

Source de vérité : `packages/plan-schema/src/schema.ts` (Zod). JSON Schema généré :
`packages/plan-schema/schema/plan.schema.v0.1.json` (`pnpm --filter @reperage/plan-schema generate-schema`).
Choix argumentés : `docs/adr/0002-format-plan-schema.md`.

## Repère et unités

- Toutes les géométries sont en **mètres**, dans le repère local du niveau.
- Origine : coin haut-gauche de l'**image redressée** du niveau ; x vers la droite, **y vers le bas**.
- `pixel redressé × scale.metersPerPixel = mètres`.
- Pas de géoréférencement en v0.1 (l'export GeoJSON est en repère local, y inversé).

## Structure

```text
Building
├── schemaVersion   "0.1.0"
├── id, name, address?
├── referenceEntrance? { levelId, elementId?, position }   entrée des secours (orientation)
├── levels: Level[]
├── layers: Layer[]                                         réservé : positions IoT, zones de feu…
└── metadata { createdAt, updatedAt, author?, version, status: draft|validated, validatedAt? }

Level
├── id, label ("RDC", "R+1"… tel qu'écrit), order (0 = RDC, -1 = sous-sol)
├── source? { imageId, fileName?, pdfPage?, width, height,             image d'origine (px)
│             corners? [4 points px source : HG, HD, BD, BG],
│             homography [9 nombres, source → redressée],
│             rectifiedImageId?, rectifiedWidth, rectifiedHeight, preprocessing? }
├── scale { metersPerPixel, method, uncertainty, calibration? { p1, p2, distanceMeters } }
└── elements: PlanElement[]
```

`scale.method`, du plus au moins fiable : `scaleBar`, `dimension` (cote), `manual`,
`doorWidth` (estimation), `provisional` (défaut, 0,02 m/px, incertitude 1 = 100 %).

## Éléments

Champs communs : `id`, `kind`, `confidence` (0–1), `status` (`auto` détecté non vérifié,
`confirmed` vérifié, `manual` ajouté à la main), `source` (`auto` | `manual`), `note?`.

| `kind`            | Géométrie                                | Autres champs                                   |
| ----------------- | ---------------------------------------- | ----------------------------------------------- |
| `wall`            | `points` (polyligne ≥ 2)                 | `thickness` (m)                                 |
| `room`            | `polygon` (≥ 3, fermé implicitement)     | `name?` (OCR ou saisi)                          |
| `door`            | `position` (centre)                      | `width` (m), `angle` (rad), `swing`             |
| `emergencyExit`   | `position`                               | `angle`, `isFinal`, `label?`                    |
| `evacuationRoute` | `polygon?` (bande) et/ou `path?` (ligne) | `alternate` (tirets)                            |
| `stair`           | `polygon`                                | `connectsLevelIds`                              |
| `elevator`        | `polygon`                                | `connectsLevelIds`                              |
| `equipment`       | `position`                               | `equipmentType`, `isoCode?` (voir `legende.md`) |
| `label`           | `position` (centre du texte)             | `text`, `height?` (m), `roomId?`                |
| `youAreHere`      | `position`                               |                                                 |

## Exemple minimal

```json
{
  "schemaVersion": "0.1.0",
  "id": "b1",
  "name": "Bureaux Saint-Loubès",
  "levels": [
    {
      "id": "l1",
      "label": "1ER ETAGE",
      "order": 1,
      "scale": { "metersPerPixel": 0.02, "method": "provisional", "uncertainty": 1 },
      "elements": [
        {
          "id": "w1",
          "kind": "wall",
          "points": [
            [0, 0],
            [10, 0]
          ],
          "thickness": 0.2,
          "confidence": 0.8,
          "status": "auto",
          "source": "auto"
        },
        {
          "id": "e1",
          "kind": "emergencyExit",
          "position": [10, 5],
          "angle": 0,
          "isFinal": true,
          "confidence": 1,
          "status": "manual",
          "source": "manual"
        }
      ]
    }
  ],
  "layers": [],
  "metadata": {
    "createdAt": "2026-11-15T10:00:00Z",
    "updatedAt": "2026-11-15T10:00:00Z",
    "version": 0,
    "status": "draft"
  }
}
```

## Exports

- **JSON** : le `Building` tel quel (format natif, rechargeable).
- **SVG** : un niveau, 1 unité = 1 m (`levelToSvg`).
- **GeoJSON** : repère local en mètres, y inversé, propriétés inspirées d'OSM Simple Indoor
  Tagging (`indoor=room`, `door=yes`, `entrance=emergency`, `level=*`…) (`buildingToGeoJSON`).
- **Annotation** : un seul niveau, `source.fileName = plans/<image>`, pour `data/annotations/`.

## Évolution

Toute modification incompatible incrémente `SCHEMA_VERSION` et ajoute une migration dans
`validate.ts` (`migrateBuilding`) ainsi qu'un nouveau fichier JSON Schema.
