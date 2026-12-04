# Jeu de test « plans de l'école » (T-01, T-02)

Photos de plans d'évacuation **réels** prises à l'ECE, pour mesurer la numérisation sur notre
terrain de démonstration (PRD lot A4, cahier des charges §8.2 « jeu de test » et §8.5). Ce
dossier est séparé de `plans/`, qui ne doit jamais être modifié (voir ADR 0008).

> **État : vide.** Les photos sont à fournir par l'équipe (coordination : protocole de tests).

## Protocole de prise de vue (5 à 10 photos)

1. Choisir 2 à 4 plans différents (rez-de-chaussée, étage, sous-sol si possible).
2. Pour chaque plan, au moins : une photo **de face**, une **de biais (~30°)**, une **de biais
   (~45°)** ; si le plan est sous plexiglas, une avec **reflet** marqué (fenêtre, néons).
3. Téléphone tenu comme le ferait un chef d'agrès : debout, sans trépied, plan entier dans le
   cadre, flash désactivé (une photo avec flash en plus si reflets).
4. Pas de personne ni de visage dans le cadre (dépôt public). Demander l'accord de l'école.
5. Format JPEG d'origine (pas de capture d'écran ni de recadrage).

## Nommage

`ece-<bâtiment>-<niveau>-<angle>-<condition>.jpg`, en minuscules sans accents, par exemple :

- `ece-e1-rdc-face-normal.jpg`
- `ece-e1-rdc-biais30-normal.jpg`
- `ece-e1-r1-biais45-reflet.jpg`

## Mesurer

```bash
pnpm engine:run:ece   # pipeline sur plans-ece/ → data/predictions-ece/ (temps par étape, comptages)
pnpm eval:ece         # + rapport Markdown dans ml/eval/reports/ece/
pnpm test             # le test « jeu de test ECE » vérifie < 10 s par photo dès qu'il y a des photos
```

Pour les métriques de détection et d'échelle (T-02), annoter chaque plan dans l'application puis
« Plus → Exporter comme annotation » et copier le fichier dans `data/annotations/` (voir
`CONTRIBUTING.md`). Pour l'écart d'échelle, mesurer sur place au mètre ruban une distance visible
sur le plan (largeur d'un couloir, d'une porte) et la noter dans la fiche de résultat.
