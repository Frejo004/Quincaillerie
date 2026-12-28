# Besoins produit — Quincaillerie Bénin

## Objectif
Application en français pour les quincailleries de détail et de quartier au Bénin. Les montants sont des entiers en FCFA. L’interface doit rester lisible, simple et utilisable sur ordinateur et téléphone.

## Périmètre de cette phase
- Écrans de gestion du stock : liste/recherche, création et édition des articles, unités de vente, mouvements et alertes.
- Écrans d’inventaire : comptage brouillon, comparaison avec le stock théorique, motif d’écart, validation par gérant et ajustement traçable.
- Parcours de vente rapide et écran d’encaissement/caisse, incluant moyens de paiement et reçu non fiscal.
- Premières règles de séparation gérant/vendeur et isolation des lignes par boutique.
- Tests des règles métier importantes : quantités, FCFA, idempotence des mouvements, inventaire et autorisations.

## Règles métier
- Les ventes validées ne sont pas supprimées ; une annulation future devra être motivée et auditée.
- Le stock est un journal de mouvements signés ; une correction ne remplace pas silencieusement un total.
- Chaque mouvement client possède une clé d’idempotence pour éviter les doublons lors des reprises.
- L’inventaire capture une quantité théorique, un comptage et un écart ; sa validation doit créer les ajustements une seule fois.
- Les prix d’achat et marges sont des données gérant uniquement, séparées des données accessibles au vendeur.
- Le gérant peut ouvrir, compter et valider un inventaire. Un vendeur peut effectuer ventes et encaissements ; un comptage vendeur ne sera possible que s’il est explicitement autorisé.
- Les données métier sont toujours limitées à la boutique de l’utilisateur.
- Jusqu’à activation réelle de la facturation normalisée DGI, le reçu porte la mention « Reçu non fiscal ».

## Contraintes et éléments non livrés dans cette phase
Le projet est actuellement un projet WebDev React/Express/tRPC avec Drizzle et base gérée MySQL-compatible. Cette phase utilise la base gérée disponible et son dialecte Drizzle sans la présenter comme PostgreSQL. L’architecture demandée PostgreSQL local + Electron Windows, la PWA hors ligne complète/Dexie, Supabase, le protocole de synchronisation multi-appareils, l’impression, les sauvegardes/restaurations et la certification DGI ne sont pas réalisés par ces écrans ; ils exigent des phases séparées.
