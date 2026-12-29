# Architecture et design — Quincaillerie Bénin

## Architecture actuelle du projet
React + Vite côté client, Express + tRPC côté serveur, Drizzle ORM et PostgreSQL local. Les routes métier sont placées dans `server/routers.ts`, les fonctions métier dans `server/quincaillerie.ts`, l’accès à la base et les comptes dans `server/db.ts`, l’authentification dans `server/_core/auth.ts`, le schéma dans `drizzle/schema.ts`, les pages dans `client/src/pages/` et les composants partagés dans `client/src/components/`. Les procédures protégées utilisent l’authentification locale (e-mail et mot de passe, session en cookie signé).

Le modèle de stock est implanté en PostgreSQL, avec UUID/identifiants stables, quantité décimale en unité de base, FCFA en BIGINT, boutiques et utilisateurs référencés, journal de mouvements append-only, clé idempotente unique, inventaires et lignes de comptage. Les prix d’achat sont séparés du catalogue public vendeur. Toute modification de schéma est additive et migrée via Drizzle. Ne pas imprimer ou exposer `DATABASE_URL`.

## Design
L’identité visuelle, ses règles et le journal des décisions sont dans [design.md](design.md).

## Limites présentes
Les livrables natifs du cahier des charges — installateur Electron avec PostgreSQL embarqué, PWA Dexie hors ligne, Supabase et synchronisation bidirectionnelle — ne sont pas inclus dans la phase actuelle. L’application s’exécute sur Node.js avec un PostgreSQL installé séparément. Ne pas affirmer qu’une synchronisation ou une expérience hors ligne est opérationnelle sans implémentation et tests dédiés.
