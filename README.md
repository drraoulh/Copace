# COOPACE

Application de terrain de COOPACE COOP-CA : producteurs, parcelles, achats de cacao, avances, sacs, lots, magasin, formations et suivi des enfants, avec ou sans réseau.

- `mobile/` : application iOS et Android (React Native, Expo).
- `admin/` : site web des superviseurs et administrateurs (React). Il réutilise les formulaires et calculs de `mobile/src`.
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

## Lancer le site de gestion

```bash
(cd mobile && npm install)
cd admin
npm install
npm run dev         # http://localhost:5173
npm run build       # site à héberger, dans admin/dist
npm run demo        # démo en un seul fichier : admin/dist/index.html
```

Les fiches restent en mémoire : rien n'est enregistré sur l'ordinateur. La carte utilise OpenStreetMap.

## Installer le serveur

1. Créer un projet Supabase et appliquer `supabase/migrations/`.
2. Désactiver l'inscription libre dans Authentication.
3. Créer le premier compte dans Authentication, puis le nommer administrateur dans l'éditeur SQL : `update profiles set role = 'admin', active = true where id = '<identifiant du compte>';`. Déployer aussi la fonction `supabase/functions/comptes` (vérification du jeton activée). Ensuite, tout se fait dans la page Équipe du site : secteurs, création des comptes, rôles et nouveaux mots de passe.
   Avant la mise en service, désactiver les comptes `@coopace.test`.
4. Copier `mobile/.env.example` en `mobile/.env.local` et y mettre l'adresse et la clé publique. Faire de même avec `admin/.env.example`.

## Règles importantes

- **Rien ne se perd** : la saisie est sauvegardée en brouillon à chaque réponse. Seules les fiches enregistrées partent au serveur.
- **Deux agents sur la même fiche** : aucune version n'est écrasée, l'agent choisit dans l'onglet Envoi.
- **Accès par secteur**, contrôlé par le serveur. L'historique complet des changements est gardé dans `record_history`.
- **Suivi des enfants confidentiel** : seuls l'auteur, les superviseurs du secteur et les administrateurs y ont accès.
- **Un achat exige une parcelle** : c'est ce qui rend un lot traçable.
- **Avances** : le reste dû est toujours recalculé (avances, moins remboursements, moins retenues sur achats). Il n'est stocké nulle part.
- **Sacs** : le QR code contient le numéro interne de l'achat et celui du sac, jamais de nom. Un sac = un seul achat.
- **Magasin** : le stock est la somme des mouvements. Un séchage transforme les fèves fraîches en fèves sèches.
- **Coordonnées** : l'agent tape les points lus sur un GPS de terrain (degrés ou UTM 32/33 N, WGS 84), voir `mobile/src/core/coords.ts`. Le GPS du téléphone sert de secours. L'origine est gardée avec chaque position.
- **Inspections internes** : la liste des points est dans `mobile/src/core/criteria.ts`, à faire valider par COOPACE et son organisme de certification. Ne jamais réutiliser une clé. Seul un superviseur ou un administrateur décide, et le serveur le contrôle.
- **Alerte de volume** : réglages `DRY_RATIO`, `MAX_KG_HA` et début de campagne dans `mobile/src/core/calc.ts`, à faire valider par COOPACE.
- Aucun vrai nom, numéro ou position de producteur dans ce dépôt.

Si un agent perd un secteur, les fiches déjà reçues restent sur son téléphone jusqu'à sa déconnexion.

## Ajouter une question à un formulaire

Tout est dans `mobile/src/forms/index.ts` : ajouter une ligne suffit, l'écran, la sauvegarde et l'envoi suivent.

## Tester les règles du serveur

Sur un PostgreSQL vide et jetable : `supabase/tests/stub.sql`, puis la migration, puis `supabase/tests/rules.sql`.
