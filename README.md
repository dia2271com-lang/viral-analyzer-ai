# Business Manager AI

Application web de gestion pour petits commerces, avec une interface française adaptée au mobile.

## Fonctionnalités

- Création de compte et connexion par e-mail avec Supabase Auth.
- Données privées par utilisateur grâce aux politiques Row Level Security (RLS).
- Tableau de bord : ventes terminées, commandes, clients, stocks faibles, dépenses et résultat estimé.
- Gestion des clients.
- Gestion des produits, prix et stocks avec ajustement des quantités.
- Création de commandes avec déduction automatique du stock et suivi du statut.
- Enregistrement et suppression des dépenses.
- Devise de compte : GNF par défaut, EUR ou USD sélectionnable avant la première saisie.
- Interface responsive pour téléphone et ordinateur.

## Configuration

Variables d'environnement requises :

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

La clé publishable peut être exposée au navigateur. Ne jamais mettre une clé `service_role` ou une clé secrète dans une variable `NEXT_PUBLIC_*`.

Les tables utilisées sont préfixées `bmai_` afin de rester séparées des autres applications du projet Supabase. Toutes les tables métier sont protégées par RLS et les lignes sont limitées à leur propriétaire.

## Lancer en local

```bash
npm install
npm run dev
```

## Limites actuelles

- Les paiements, factures PDF, export comptable, rôles d'équipe et fonctions IA ne sont pas encore activés.
- Le résultat affiché correspond aux commandes marquées « Terminée » moins les dépenses saisies. Il ne remplace pas une comptabilité certifiée.
