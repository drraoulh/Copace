# COOPACE

Application de terrain de COOPACE COOP-CA : producteurs, parcelles, achats de cacao, lots, formations et suivi des enfants, avec ou sans réseau.

- `mobile/` : application iOS et Android (React Native, Expo).
- `supabase/` : base de données, droits d'accès et tests.

## Lancer l'application

```bash
cd mobile
npm install
npx expo start      # puis scanner le QR code avec Expo Go
npm test            # règles, calculs et synchronisation
npm run typecheck
npm run demo        # crée dist/COOPACE-demo.html, une démo en un seul fichier
```

Dans Expo Go, la base du téléphone n'est pas chiffrée : n'y mettez pas de vraies données. Le chiffrement (SQLCipher) est actif dans les versions compilées avec `npx eas-cli@latest build`.

## Installer le serveur

1. Créer un projet Supabase et appliquer `supabase/migrations/`.
2. Désactiver l'inscription libre dans Authentication.
3. Ajouter les secteurs dans `sectors`, créer les comptes dans Authentication, puis une ligne par agent dans `profiles` (`role` : `agent`, `superviseur` ou `admin`).
4. Copier `mobile/.env.example` en `mobile/.env.local` et y mettre l'adresse et la clé publique.

## Règles importantes

- **Rien ne se perd** : la saisie est sauvegardée en brouillon à chaque réponse. Seules les fiches enregistrées partent au serveur.
- **Deux agents sur la même fiche** : aucune version n'est écrasée, l'agent choisit dans l'onglet Envoi.
- **Accès par secteur**, contrôlé par le serveur. L'historique complet des changements est gardé dans `record_history`.
- **Suivi des enfants confidentiel** : seuls l'auteur, les superviseurs du secteur et les administrateurs y ont accès.
- **Un achat exige une parcelle** : c'est ce qui rend un lot traçable.
- Aucun vrai nom, numéro ou position de producteur dans ce dépôt.

Si un agent perd un secteur, les fiches déjà reçues restent sur son téléphone jusqu'à sa déconnexion.

## Ajouter une question à un formulaire

Tout est dans `mobile/src/forms/index.ts` : ajouter une ligne suffit, l'écran, la sauvegarde et l'envoi suivent.

## Tester les règles du serveur

Sur un PostgreSQL vide et jetable : `supabase/tests/stub.sql`, puis la migration, puis `supabase/tests/rules.sql`.
