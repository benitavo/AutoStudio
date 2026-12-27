# Tâches : refonte du site

**Plan** : [plan.md](plan.md). Cochées au fil de l'exécution.

## Préparation

- [x] T001 Branche locale `refonte/site-vendeur` depuis `main`
- [x] T002 Base Postgres locale `virtuauto`, `.env.local` (base locale, emails journalisés, pas de contournement d'authentification), migrations et compte de démonstration
- [x] T003 Captures de référence du site actuel et des sites concurrents, 1440 et 390 px

## Système visuel et site public

- [x] T010 Jetons (Tailwind, `globals.css`), police Archivo, logo SVG
- [x] T011 En-tête, pied de page, bande d'appel, comparateur avant/après, tarifs, FAQ partagés
- [x] T012 Accueil en sections, défilement natif, ancres sous l'en-tête
- [x] T013 Tarifs, fonctionnalités, à propos, contact, démo, aide, nouveautés, guides, blog, pages légales sur le nouveau gabarit
- [x] T014 Suppression de la scène 3D, des composants et des clés de traduction sans usage

## Authentification et application

- [x] T020 Gabarit commun des pages de connexion, retour sûr à la page demandée, plan choisi rappelé
- [x] T021 Cadre de l'application, logo, facturation (plan conseillé, pas de promesse de durée), kit de marque
- [x] T022 Éditeur : session rechargée avant un rendu, erreurs annoncées (`role="alert"`)
- [x] T023 Facturation : « Choisir un plan » sans abonnement mène aux plans, message clair si le paiement est indisponible

## Images

- [x] T030 Audit des photos du site, suppression des images douteuses ou inutilisées
- [x] T031 Citadine ordinaire : photo et 4 rendus contrôlés ; vraie retouche (budget : 0,40 € dépensés sur 1,50 €)
- [x] T032 Images du blog et des guides recomposées depuis les vrais rendus
- [x] T033 Variantes 720 px des comparateurs pour les téléphones

## Tests

- [x] T040 Suite Playwright du site public (toutes les pages, 1440 et 390 px)
- [x] T041 Suite Playwright du parcours client, avec un vrai rendu en option (`E2E_RENDER=1`)
- [x] T042 Test hors ligne de `fulfillment.ts` sur la base locale (idempotence comprise)
- [x] T043 Lighthouse mobile de l'accueil : accessibilité 100, SEO 100 ; performance 86 à 88 (objectif 90 non atteint, voir le compte rendu)

## Revue et livraison

- [x] T050 Revue de code (10 points) et revue de sécurité (1 redirection ouverte), tous corrigés ; nouvelle passe de tests
- [x] T051 Avance rapide de `main` et `git push origin main`
