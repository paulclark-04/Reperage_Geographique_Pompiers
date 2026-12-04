# STATUS — software tablette (PRD `docs/PRD-software.md`)

Rendu Jalon 3 : **lundi 14 décembre 2026, 18h**. Mis à jour à chaque lot. Chiffres = mesures
réelles (commande indiquée), sans arrondi flatteur.

## Lots

Chaque lot = une branche empilée sur la précédente + une PR dans le fork
(`paulclark-04/Reperage_Geographique_Pompiers`, voir « Décisions »). Un lot n'est « fait » que
si `pnpm test && pnpm lint && pnpm typecheck && pnpm format:check && pnpm build` sont verts et
qu'un sous-agent qui n'a pas écrit le code l'a relu contre le PRD et le cahier des charges.

| Lot | Branche                   | Objectif (PRD)                                                           | Critère de fin                                                                                 | État    |
| --- | ------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------- |
| L0  | `chore/status-and-format` | Base de travail : STATUS.md, PRD versionné, `format:check` vert          | Les 5 commandes vertes sur la base existante                                                   | fait    |
| L1  | `feat/door-scale`         | A1 — échelle par porte 90 cm (EF-P5) + estimation par médiane des portes | 2 touchers fixent l'échelle `doorWidth` ±10 % ; tests du calcul                                | à faire |
| L2  | `feat/entrance-heading`   | A3 — `referenceEntrance.heading` (schéma, UI flèche, export)             | Export JSON d'un plan validé : image (px), échelle, murs, portes, issues, entrée + cap, niveau | à faire |
| L3  | `feat/door-detection`     | A2 — détection heuristique des portes (timebox 1 jour)                   | Heuristique mesurée (`pnpm engine:run`, `pnpm eval`), résultat noté honnêtement                | à faire |
| L4  | `docs/plans-ece`          | A4 — jeu de test de l'école : dossier, protocole, commande de mesure     | ADR + protocole + mesure prête ; photos = **bloqué par l'équipe**                              | à faire |
| L5  | `feat/tracking-core`      | B1 contrat `PositionMessage`, B3 `PositionSource`, simulateur, WebSocket | Paquet `@reperage/tracking` testé : 3 scénarios, 1–4 pompiers, 1–2 Hz, WebSocket décodé        | à faire |
| L6  | `feat/tracking-view`      | B2 repère pompier → plan, B4 affichage, B5 alertes (mode **Suivi**)      | Simulateur : 4 pastilles à 1–2 Hz, bonne pièce, détresse < 1 s, perte de liaison ; captures    | à faire |
| L7  | `feat/tracking-replay`    | B6 (Could) — journal IndexedDB, rejouer, export RETEX (EF-A6)            | Une session simulée se rejoue et s'exporte en JSON                                             | à faire |
| L8  | `docs/final`              | README (ce qui marche + démo Suivi), tableau exigence → test             | Tableau complet, chaque Must relié à un test qui passe                                         | à faire |

## Décisions prises (seul, faute de réponse ; à valider par l'équipe)

- **Dépôt** : le compte de Paul n'a pas le droit d'écriture sur
  `vianneydemaximy/Reperage_Geographique_Pompiers` (`permissions.push = false`). Branches
  poussées sur le fork `paulclark-04/Reperage_Geographique_Pompiers`, PR empilées **dans le
  fork** (base = lot précédent) pour garder des diffs lisibles. Aucune PR ouverte sur le dépôt
  de l'équipe tant que Vianney n'a pas donné l'accès (voir « Bloqué par l'équipe »).
- **Format** : `ml/eval/reports/` (rapports générés) ajouté à `.prettierignore` ; les autres
  Markdown reformatés par Prettier (contenu inchangé). La CI vérifie `format:check`.

## Bloqué par l'équipe

| Sujet                                      | Qui     | Bouchon en place       |
| ------------------------------------------ | ------- | ---------------------- |
| Accès en écriture au dépôt (collaborateur) | Vianney | Fork + PR dans le fork |

## Journal

- 2026-12-04 — Base mesurée : 52 tests verts (schéma 25, moteur 18, tablette 9), lint et
  typecheck verts, `format:check` rouge (9 Markdown) → corrigé en L0.
