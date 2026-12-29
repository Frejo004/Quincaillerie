# Design : identité « Comptoir »

Outil de caisse utilisé debout, vite, souvent au doigt et parfois en plein jour. Le montant à payer commande l'écran.

## Règles
- **Couleurs** : vert foncé pour la structure et la sélection, jaune pour une seule action par écran (encaisser), rouge pour les alertes et les écarts. Toutes les valeurs sont les variables `--c-*` de `client/src/app.css` ; aucune couleur directement dans les écrans.
- **Texte** : Barlow, 15 px minimum (13 px pour le menu mobile). Barlow Condensed pour les montants. Polices servies par l'application, sans Internet.
- **Formes** : angles droits, aplats et filets. Pas d'ombre ni de dégradé, pas de petit titre en majuscules au-dessus des titres.
- **Vente** : tuiles à toucher et total géant. **Stock, mouvements, inventaire** : lignes de registre, chiffres alignés à droite.
- **Cibles tactiles** : 44 px au minimum.
- **Mouvement** : seulement en réponse à une action, 0,5 s au plus ; `prefers-reduced-motion` respecté.
- **Vocabulaire** : un verbe précis par bouton (« Encaisser », « Clôturer la caisse »).
- **Notifications** : en bas à gauche sur ordinateur, bandeau du haut sur mobile et tablette ; jamais sur le menu ni sur « Encaisser ».
- **Icônes** : Lucide uniquement.
- Ne jamais annoncer une vente avant la réponse du serveur.

## Journal
- 29/12/2026 : trois directions comparées (Comptoir, Registre, Enseigne). Retenu : Comptoir pour la vente, tableaux de Registre pour le stock et l'inventaire. Remplace le bleu et l'orange d'origine.
- 29/12/2026 : le nom du client devient obligatoire dès qu'il reste un crédit.
