# Architecture et design — Quincaillerie Bénin

## Architecture actuelle du projet
React + Vite côté client, Express + tRPC côté serveur, Drizzle ORM et PostgreSQL local. Les routes métier sont placées dans `server/routers.ts`, les fonctions métier dans `server/quincaillerie.ts`, l’accès à la base et les comptes dans `server/db.ts`, l’authentification dans `server/_core/auth.ts`, le schéma dans `drizzle/schema.ts`, les pages dans `client/src/pages/` et les composants partagés dans `client/src/components/`. Les procédures protégées utilisent l’authentification locale (e-mail et mot de passe, session en cookie signé).

Le modèle de stock est implanté en PostgreSQL, avec UUID/identifiants stables, quantité décimale en unité de base, FCFA en BIGINT, boutiques et utilisateurs référencés, journal de mouvements append-only, clé idempotente unique, inventaires et lignes de comptage. Les prix d’achat sont séparés du catalogue public vendeur. Toute modification de schéma est additive et migrée via Drizzle. Ne pas imprimer ou exposer `DATABASE_URL`.

## Design approuvé
- **Mouvement :** tableau de bord métier sobre inspiré des outils de caisse et d’inventaire, avec une navigation latérale compacte sur ordinateur et des actions prioritaires facilement accessibles sur téléphone.
- **Principes :** lisibilité en boutique, parcours courts, actions destructrices explicites, chiffres saillants en FCFA, état et erreurs visibles.
- **Couleurs :** bleu profond pour la structure et la confiance ; orange pour les actions prioritaires, alertes et validations ; fonds ivoire/blanc cassé pour les longues listes ; rouge réservé aux erreurs et ruptures critiques.
- **Disposition :** navigation latérale sur grand écran, en-tête utilitaire et contenu par sections ; sur mobile, navigation compacte en bas et formulaires à une colonne.
- **Motifs :** barre d’état de synchronisation/connexion, badges de stock, boutons primaires orange larges.
- **Interactions :** rechercher avant de créer, confirmation claire de vente/inventaire, retours de réussite/erreur immédiatement visibles, valeurs exprimées en FCFA entiers.
- **Animations :** discrètes et fonctionnelles seulement (état actif, ouverture de panneau) ; respecter `prefers-reduced-motion`.
- **Typographie :** sans-serif système pour lisibilité et rapidité, chiffres tabulaires pour prix/quantités.
- **Essence de marque :** la caisse et le stock de quartier, conçus pour vendre vite et compter juste. Personnalité : directe, fiable, pratique.
- **Voix :** libellés en français simple ; exemples : « Nouvelle vente », « Valider l’inventaire ».
- **Marque :** pictogramme simple de caisse/étagère en bleu profond et accent orange, pas d’illustration décorative dans les écrans métier.

## Limites présentes
Les livrables natifs du cahier des charges — installateur Electron avec PostgreSQL embarqué, PWA Dexie hors ligne, Supabase et synchronisation bidirectionnelle — ne sont pas inclus dans la phase actuelle. L’application s’exécute sur Node.js avec un PostgreSQL installé séparément. Ne pas affirmer qu’une synchronisation ou une expérience hors ligne est opérationnelle sans implémentation et tests dédiés.
