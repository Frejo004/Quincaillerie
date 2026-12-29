# Quincaillerie Bénin

Gestion de stock, inventaires, ventes et caisse. React + Vite, Express + tRPC, Drizzle ORM, PostgreSQL local.

## Installation

Prérequis : Node.js 22 ou plus, pnpm, PostgreSQL en service sur la machine.

1. `pnpm install`
2. Copier `.env.example` vers `.env`, puis renseigner `DATABASE_URL` et `SESSION_SECRET`.
3. `pnpm db:setup` : crée la base si besoin et applique les migrations.
4. `pnpm dev`, puis ouvrir http://localhost:3000 et créer un compte.

## Commandes

- `pnpm dev` : serveur de développement (port `PORT`, 3000 par défaut).
- `pnpm build` puis `pnpm start` : construit et sert la version de production.
- `pnpm db:migrate` : applique les migrations versionnées.
- `pnpm db:push` : génère une migration après modification de `drizzle/schema.ts`, puis l'applique.
- `pnpm db:test-user` : crée le compte de test défini par `TEST_USER_EMAIL` et `TEST_USER_PASSWORD` dans `.env`, avec sa boutique.
- `pnpm check` / `pnpm test` : types et tests.

Les tests de `server/postgres.test.ts` s'exécutent seulement si `TEST_DATABASE_URL` désigne une base dédiée aux tests : ils y écrivent des données.

## Comptes

L'authentification est locale : adresse e-mail et mot de passe (haché avec scrypt), session de 30 jours dans un cookie signé par `SESSION_SECRET`. Changer ce secret déconnecte tout le monde.
