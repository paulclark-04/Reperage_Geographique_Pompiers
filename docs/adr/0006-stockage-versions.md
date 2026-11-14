# ADR 0006 — Stockage local IndexedDB et versions validées

- Statut : accepté
- Date : 2026-11-15

## Contexte

Les plans, photos et historiques doivent rester sur la tablette, hors ligne, et survivre au
redémarrage. Chaque validation crée une version horodatée consultable.

## Décision

- **Dexie** (IndexedDB) avec trois tables : `buildings` (dernier état), `images` (photo
  source et image redressée, en Blob), `versions` (instantané complet par validation).
- Sauvegarde automatique différée (400 ms) à chaque modification.
- Annuler/rétablir en mémoire (instantanés immuables, 100 niveaux), un seul point
  d'historique par geste de glisser.
- **Valider** incrémente `metadata.version`, enregistre l'instantané et passe en
  Consultation. Une version restaurée redevient un brouillon (annulable).
- Aucune suppression sans confirmation ; supprimer un bâtiment supprime aussi ses images et
  versions.

## Conséquences

- Synchronisation entre tablettes : hors périmètre (exports JSON en attendant).
- iPadOS peut purger le stockage d'une PWA non installée : demander `persist()` et
  installer l'application sur l'écran d'accueil.
