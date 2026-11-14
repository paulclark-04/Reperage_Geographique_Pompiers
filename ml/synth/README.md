# Générateur synthétique de plans d'évacuation — notes de conception

Aucun code pour l'instant. Objectif : produire en masse des couples **(image, annotation
plan-schema v0.1.0)** pour entraîner des modèles légers, faute de disposer de milliers de
photos annotées à la main.

## 1. Plans procéduraux

- **Topologie** : partition récursive d'un rectangle (ou d'un polygone en L, en U) en
  pièces ; couloirs générés comme bandes reliant les pièces ; portes placées sur les murs
  partagés, avec largeur réaliste (0,8–1,4 m) et sens d'ouverture.
- **Circulations verticales** : escaliers (hachures, flèche de montée) et ascenseurs
  (carré barré) posés le long des couloirs.
- **Issues** : sorties finales sur le contour extérieur ; issues intermédiaires.
- **Cheminements** : plus court chemin (graphe des pièces/couloirs) depuis « vous êtes
  ici » vers les issues ; rendu en bande verte ou ligne fléchée, alternatif en tirets.
- **Textes** : noms de pièces (dictionnaire français : bureau, salle de réunion, local
  technique, numéros 2104…), titre, légende, adresse, échelle graphique.
- **Échelle** : `metersPerPixel` connu par construction ; barre d'échelle ou cotes
  dessinées pour entraîner l'estimation d'échelle.

## 2. Pictogrammes ISO 7010

- Jeu de SVG (E001–E004 issues, F001 extincteur, F002 RIA, F005 déclencheur manuel,
  E003 premiers secours, E010 DAE, E007 point de rassemblement…) rastérisés à
  différentes tailles, rotations faibles et contrastes.
- Correspondance `equipmentType` ↔ code ISO : voir `docs/legende.md`.
- **Licences** : vérifier et consigner la licence de **chaque** fichier SVG récupéré sur
  Wikimedia Commons (elles varient : domaine public, CC BY-SA…). Tenir un fichier
  `synth/assets/LICENSES.md` dès l'import.

## 3. Styles variés

- Épaisseur et couleur des murs (noir, gris, bleu), remplissage des pièces, polices,
  densité de texte, présence d'un cartouche, d'une légende, d'un plan de situation.
- Mise en page : plan seul, plan + légende latérale, plusieurs niveaux sur une feuille.
- Fond : papier blanc, jaunissement, cadre plastique, affiche sous vitre.

## 4. Augmentations « photo »

Appliquées après rendu, les annotations étant transformées en conséquence :

- **Perspective** : homographie aléatoire (prise de vue de biais) ; les coins du plan
  deviennent la vérité terrain pour la détection de coins.
- **Reflets** : taches spéculaires et dégradés (vitre, plastique).
- **Flou** : bougé, mise au point.
- **Faible luminosité** : gamma, bruit de capteur, balance des blancs.
- **Compression JPEG** : qualités 40–95, redimensionnements.
- Occultations partielles (doigt, cadre, extincteur réel devant le plan).

## 5. Sorties

- `image.jpg` + `annotation.json` (Building plan-schema v0.1.0, coordonnées en mètres,
  `source.corners` et `homography` renseignés), plus des masques prêts à l'emploi
  (murs, cheminements) et des boîtes pour les pictogrammes.
- Graine aléatoire enregistrée dans l'annotation (`source.preprocessing`) pour la
  reproductibilité.
- Validation systématique avec le JSON Schema et passage par `eval/` (une prédiction
  « parfaite » doit obtenir 100 %).
