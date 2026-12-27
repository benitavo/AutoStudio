# Mise en ligne de VirtuAuto : configuration des tableaux de bord

Tu vas configurer, dans les tableaux de bord ouverts dans ce navigateur, tout ce qu'il faut pour
mettre en ligne VirtuAuto. VirtuAuto est un SaaS Next.js : un garagiste importe la photo d'une
voiture, l'IA remplace l'arrière-plan. Le code est prêt. Il ne reste que des réglages dans Prisma,
Vercel, le registrar du domaine, Resend, Stripe et Google Cloud. Tu ne modifies aucun code.

## Informations à utiliser (Benoit les remplit avant de lancer)

- Domaine : `[DOMAINE]` (exemple : `virtuauto.fr`, sans `www`)
- Registrar du domaine (où sont gérés les DNS) : `[REGISTRAR]`
- Équipe Vercel qui héberge le projet : `[ÉQUIPE VERCEL]` (dépôt GitHub `Rbd-Antoine/AutoStudio`)
- Compte Stripe à utiliser : `[COMPTE STRIPE]`
- Adresse de contact affichée sur le site : `[EMAIL CONTACT]`
- Administrateurs (crédits illimités) : `[EMAILS ADMIN, séparés par des virgules]`
- Mentions légales : nom de l'exploitant `[NOM PRÉNOM]`, NIF `[NIF]`, TVA `[N° TVA ou mention d'exonération]`

Si une de ces informations manque encore entre crochets, arrête-toi et demande-la. Ne devine rien.

## Règles

1. **Secrets.** Clés API, `whsec_…`, `sk_live_…`, chaînes de connexion, `AUTH_SECRET` : copie-les
   d'un onglet à l'autre, mais ne les écris jamais dans tes messages, même en partie. Pour dire
   qu'une valeur est en place, écris « défini ».
2. **Demande avant d'agir** dans ces cas : un achat ou un abonnement payant (domaine, offre Vercel
   ou Prisma payante) ; la suppression ou le remplacement d'un élément déjà présent ; un DNS déjà
   utilisé par autre chose ; le compte Stripe s'il contient déjà d'autres produits (Florelis par
   exemple). Ne touche jamais à un projet, un produit ou un domaine qui n'est pas celui
   de VirtuAuto.
3. **Pas de paiement de test** avec une vraie carte. Benoit fera lui-même le parcours d'achat.
4. Avance dans l'ordre ci-dessous. Après chaque section, écris un compte rendu court : fait, en
   attente, bloqué et pourquoi.
5. Si un écran ne ressemble pas à ce qui est décrit, décris ce que tu vois et demande. N'improvise
   pas de contournement.

## 1. Base de données de production (console.prisma.io)

1. Crée une base Prisma Postgres nommée `autostudio-prod`, région Europe. Elle doit être distincte
   de toute base de test.
2. Repère ses deux chaînes de connexion :
   - **pooled** (hôte `pooled.db.prisma.io`) : elle ira dans Vercel ;
   - **directe** (hôte `db.prisma.io`) : elle sert aux migrations.
3. **Arrête-toi** et dis à Benoit : « Base créée. Les tables doivent être créées depuis le PC avant
   le premier déploiement (`prisma migrate deploy` puis `prisma db seed`) avec la connexion
   directe. » Tu ne lances rien toi-même. Reprends à la section 2 quand il te le dit.

## 2. Vercel : projet, stockage, variables

1. Dans l'équipe `[ÉQUIPE VERCEL]`, importe le dépôt `Rbd-Antoine/AutoStudio` (preset Next.js,
   branche de production `main`). Si le projet existe déjà, utilise-le.
2. Storage : crée un store **Blob** et relie-le au projet (bouton « Connect Project »). Vérifie
   ensuite que `BLOB_READ_WRITE_TOKEN` apparaît dans les variables.
3. Settings, Environment Variables, environnement **Production** uniquement. Ajoute :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | Connexion **pooled** de la section 1 |
   | `AUTH_SECRET` | Génère une valeur aléatoire d'au moins 32 caractères. Une fois en place, ne la change **jamais** : elle signe les sessions et les liens de désinscription. |
   | `NEXTAUTH_URL` | `https://[DOMAINE]` (sans `www` ni barre finale) |
   | `NEXT_PUBLIC_SITE_URL` | `https://[DOMAINE]` |
   | `EMAIL_FROM` | `VirtuAuto <noreply@[DOMAINE]>` |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | `[EMAIL CONTACT]` |
   | `CRON_SECRET` | Génère une valeur aléatoire de 64 caractères hexadécimaux |
   | `SUPERUSER_EMAILS` | `[EMAILS ADMIN]` |
   | `LEGAL_OWNER_NAME` | `[NOM PRÉNOM]` |
   | `LEGAL_TAX_ID` | `[NIF]` |
   | `LEGAL_VAT` | `[N° TVA ou mention d'exonération]` |
   | `GEMINI_API_KEY` | Google AI Studio (aistudio.google.com/apikey), clé d'un projet dont la facturation est activée. Demande à Benoit quel projet utiliser. |

   Les variables Resend, Stripe et Google viennent plus loin. Ne recopie jamais un fichier `.env`
   local : il pointe vers la base de test et contient `DEV_AUTH_BYPASS`.

## 3. Domaine

1. Vercel, Settings, Domains : ajoute `[DOMAINE]` (Production), puis `www.[DOMAINE]` en redirection
   308 vers `[DOMAINE]`.
2. Chez `[REGISTRAR]`, crée exactement les enregistrements que Vercel affiche (`A @`, `CNAME www`).
   Si un enregistrement existe déjà pour ces noms, montre-le à Benoit avant de le remplacer.
3. Attends que Vercel affiche « Valid Configuration » pour les deux. Ça peut prendre plusieurs
   minutes : passe à la section 4 en attendant et reviens vérifier.

## 4. Resend (emails)

1. Resend, Domains, Add Domain : `[DOMAINE]`, région Ireland (eu-west-1).
2. Chez `[REGISTRAR]`, crée les enregistrements affichés (`resend._domainkey` et `send`, en TXT et
   MX), plus un TXT `_dmarc` de valeur `v=DMARC1; p=none;`.
3. Clique sur « Verify DNS Records » jusqu'à obtenir le statut **Verified**.
4. API Keys : crée une clé « VirtuAuto production » dans **ce même compte Resend**, puis colle-la
   dans Vercel sous `RESEND_API_KEY`.

## 5. Stripe (mode live)

Vérifie d'abord que tu es dans le compte `[COMPTE STRIPE]` et en **mode live** (pas en mode test).

1. Catalogue de produits, en euros. Ce sont les prix par défaut du site : demande à Benoit de les
   confirmer avant de les créer.

   | Produit | Type | Prix | Variable Vercel du `price_…` |
   |---|---|---|---|
   | VirtuAuto Essentiel (100 crédits / mois) | Récurrent mensuel | 39 € | `STRIPE_PRICE_ESSENTIAL` |
   | VirtuAuto Pro (300 crédits / mois) | Récurrent mensuel | 99 € | `STRIPE_PRICE_PRO` |
   | VirtuAuto Business (700 crédits / mois) | Récurrent mensuel | 199 € | `STRIPE_PRICE_BUSINESS` |
   | Pack 50 crédits | Paiement unique | 19 € | `STRIPE_PRICE_PACK_50` |
   | Pack 150 crédits | Paiement unique | 49 € | `STRIPE_PRICE_PACK_150` |
   | Pack 400 crédits | Paiement unique | 99 € | `STRIPE_PRICE_PACK_400` |

   Copie l'identifiant `price_…` (pas `prod_…`) de chaque prix dans sa variable Vercel.
2. Développeurs, Webhooks : ajoute **un seul** endpoint, `https://[DOMAINE]/api/webhooks/stripe`,
   avec ces événements : `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Copie son secret de
   signature (`whsec_…`) dans Vercel sous `STRIPE_WEBHOOK_SECRET`.
3. Développeurs, Clés API : copie la clé secrète live (`sk_live_…`) dans Vercel sous
   `STRIPE_SECRET_KEY`.
4. Paramètres, Facturation, Portail client : active le changement de moyen de paiement et
   l'historique des factures.
5. Paramètres publics de l'entreprise : nom VirtuAuto, adresse de contact `[EMAIL CONTACT]`, site
   `https://[DOMAINE]`, libellé de relevé bancaire `VIRTUAUTO`. Si ces champs sont déjà remplis
   pour une autre activité, demande avant de les changer.

## 6. Connexion Google (facultative : demande à Benoit s'il la veut maintenant)

1. Google Cloud, API et services, Identifiants : crée un « ID client OAuth 2.0 », type
   « Application Web ».
   - Origine JavaScript autorisée : `https://[DOMAINE]`
   - URI de redirection autorisé : `https://[DOMAINE]/api/auth/callback/google`
2. Google Auth Platform, Branding : nom VirtuAuto, page d'accueil `https://[DOMAINE]`,
   confidentialité `https://[DOMAINE]/legal/privacy`, conditions `https://[DOMAINE]/legal/terms`,
   domaine autorisé `[DOMAINE]`. **Sans logo** : un logo déclencherait une vérification par Google.
3. Audience : statut de publication **En production**.
4. Copie l'identifiant et le secret dans Vercel sous `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET`.

## 7. Déploiement et vérification

1. Vercel, Deployments : lance un **Redeploy** du dernier déploiement de `main`, pour que toutes
   les variables soient prises en compte.
   - Si le statut est **Blocked**, l'auteur du commit n'est pas membre de l'équipe Vercel :
     signale-le à Benoit, n'ajoute personne toi-même.
   - Si le statut est **Error**, recopie les dernières lignes du journal de build (elles ne
     contiennent pas de secrets).
2. Ouvre `https://[DOMAINE]/api/health`. Résultat attendu :
   - `missingRequired` est `[]` ;
   - `nextauthUrl` vaut `https://[DOMAINE]` ;
   - `devAuthBypass` est `false`.

   Recopie ce JSON dans ton compte rendu : il ne contient que des booléens, aucune valeur secrète.
3. Ouvre `https://[DOMAINE]/legal/mentions` et vérifie que le nom, le NIF et la TVA s'affichent.
4. Termine par la liste de ce qui reste à faire, s'il reste quelque chose. Benoit lancera ensuite
   `npx tsx scripts/check-production.ts https://[DOMAINE]` depuis son PC, puis fera un vrai
   parcours d'achat.
