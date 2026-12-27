# Constitution de VirtuAuto

Règles que toute spécification, tout plan et toute tâche de ce dépôt respectent. CLAUDE.md donne
le détail technique ; DESIGN.md, les règles visuelles ; ASSETS.md, l'origine des images.

## Principes

### I. La voiture du client ne change pas

Le produit vend une seule chose : la voiture photographiée reste identique, seul le décor change.
Toute image du site est un vrai rendu VirtuAuto, fait avec le prompt et le modèle du produit, et
contrôlée (voiture superposée à la photo d'origine, aucun logo ajouté). Une image qui ne passe pas
ce contrôle n'est pas publiée.

### II. Aucune preuve inventée

Pas d'avis, de logo client, de compteur d'utilisateurs, de chiffre de ventes ni de délai de
réponse inventés. Les avis affichés sont les avis réels approuvés (`src/lib/reviews.ts`). Les
faits mis en avant se vérifient dans le code ou par une mesure : nombre de décors, durée d'un
rendu mesurée, coût en crédits, remboursement d'un rendu échoué. Pas de « hébergé en France »,
pas de prix « HT », pas de « conçu en France » (l'éditeur est au Portugal), pas de « plus choisi ».

### III. Français clair pour un garagiste

Le site et l'application sont en français : phrases courtes, mots du métier (annonce, parc, VO),
typographie française (espace insécable avant « ? ! : ; »). Un message d'erreur dit ce qui s'est
passé et quoi faire. Le code et ses commentaires restent en anglais ; les commits, en français.

### IV. Les données partagées ne se touchent pas par accident

Le développement et les tests tournent sur une base Postgres locale (`scripts/local-db.ts`, qui
refuse toute autre URL). Aucune migration, aucun seed ni aucune écriture sur la base partagée
sans demande explicite. Aucun secret n'est affiché, recopié ni committé. Le dev appelle la vraie
clé Gemini : une série de rendus de test a un budget en euros fixé d'avance et tenu dans un
registre (`scripts/marketing/gemini-ledger.json`).

### V. Vérifié avant d'être déclaré fini

Une modification n'est terminée que lorsque `tsc`, le lint, le build, les contrôles hors ligne
(`check:*`) et la suite Playwright (`npm run test:e2e`) passent, et que les pages touchées ont été
regardées à 1440 et 390 px. Ce qui n'a pas pu être testé est dit, pas passé sous silence.

## Exigences de qualité

- Accessibilité : un seul `h1` par page, focus visible, cibles tactiles de 44 px, contrastes AA,
  `prefers-reduced-motion` respecté. Lighthouse accessibilité ≥ 95.
- Mobile : aucun débordement horizontal à 390 px, champs à 16 px, bouton d'essai visible.
- Performance : scroll natif, pas de scène 3D ni de section collante géante ; images aux tailles
  servies (`-md` 720 px pour un téléphone). Objectif Lighthouse mobile ≥ 90 sur l'accueil.
- Paiements et crédits : tout mouvement passe par `credits.ts` ou `fulfillment.ts`, idempotent.

## Gouvernance

Cette constitution prime sur les habitudes. Une exception se justifie par écrit dans le plan
concerné. Une modification de la constitution se fait par un commit qui en change la version.

**Version** : 1.0.0 | **Adoptée** : 2026-12-13 | **Dernière modification** : 2026-12-14
