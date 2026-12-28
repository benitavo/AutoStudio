# VirtuAuto

Next.js 15 · React 19 · TypeScript · Tailwind CSS · Prisma 7 (Postgres) · NextAuth v5 · Stripe · Gemini

VirtuAuto replaces the background of a dealer's vehicle photos with one of four real background
scenes, without touching the vehicle, and turns a render into short social videos.

## What's in the app

| Area | Routes | Notes |
|---|---|---|
| Marketing site | `/`, `/pricing`, `/features`, `/about`, `/contact`, `/book-a-demo`, `/blog`, `/guides`, `/guide`, `/help`, `/changelog`, `/legal/*`, `/unsubscribe` | French at `/`; home, pricing, blog and guides also under `/en`, `/es`, `/pt`, `/it`, `/de`; the other pages are French only and their prefixed URLs redirect (307) to them |
| Auth | `/signin`, `/signup`, `/check-email`, `/forgot-password`, `/reset-password` | Email + password (verification email) or Google; `?callbackUrl=` returns to the page asked for, `/signup?plan=` keeps the chosen plan |
| Editor | `/app/editor` | Up to 5 photos per run, one request per photo, 1 credit per render; retouch; marketing kit |
| Library / dashboard | `/app`, `/app/library` | Renders not downloaded within 30 days are purged |
| Brand kit | `/app/brand-kit` | Name, colour, logo used by the marketing kit |
| Billing | `/app/billing` | Stripe Checkout (plans and credit packs), customer portal |
| Admin | `/app/admin/*` | Accounts listed in `SUPERUSER_EMAILS`, email verified |

The backgrounds live in `src/lib/carBackgrounds.ts` (reference photos in `public/background/`);
the marketing site derives its style cards from the same list (`src/lib/carStyles.ts`).
Blog articles and the guide are Markdown files in `content/`.

## Local development

`.env` names the shared database. Never run `prisma migrate dev|reset`, `db push` or `db seed`
against it: work on a local Postgres named in `.env.local`, which Next.js reads ahead of `.env`.

```bash
npm install                                          # also runs `prisma generate`
# .env.local: DATABASE_URL on localhost, RESEND_API_KEY="" (emails are logged), DEV_AUTH_BYPASS="false"
npx tsx scripts/local-db.ts migrate                  # applies prisma/migrations, localhost only
npx tsx scripts/local-db.ts seed <email> <password>  # pricing, AI costs, styles, a verified account
npm run dev
```

The editor calls the real Gemini key: each render costs about 0.05 €.

With `DEV_AUTH_BYPASS="true"` (`next dev` only), `src/lib/dev-auth.ts` signs you in as the first
`SUPERUSER_EMAILS` address when there is no session, if that account exists in the database.
Never set it on Vercel.

## Tests

| Command | What it checks |
|---|---|
| `npx tsc --noEmit`, `npm run lint`, `npm run build` | types, lint, production build |
| `npm run check:watchdog`, `check:vehicle-protection`, `check:photo-check` | offline checks, no network or database |
| `npm run check:fulfillment` | plan and credit grants on the local database (refuses any other), idempotence included |
| `npm run check:safe-callback` | the sign-in return address stays on this site (tabs, backslashes, dot segments refused) |
| `npm run check:prompts`, `check:backgrounds` | the render instruction (car square in the room, frame kept) and the room picked for the car's angle (head-on, angled, or angled and mirrored) |
| `npm run check:photo-file` | the photo accepted by the home page and the editor (HEIC by its extension, 20 MB at most); a dropped photo kept 24 h and read once |
| `npm run test:e2e` | Playwright on the installed Chrome: every public page at 1440 and 390 px, then the customer journey (sign-up, email link, dashboard, editor, library, billing, brand kit, sign-out, password reset) and a photo dropped on the home page carried through sign-up or sign-in into the editor, on the local database, against `npm run dev` (it starts it if needed): without `BLOB_READ_WRITE_TOKEN`, only development keeps uploads as data URLs |
| `E2E_RENDER=1 npm run test:e2e -- --project=parcours` | the same journey with one real render and one refused photo (about 0.05 €) |
| `python -m pytest services/vehicle-protection/tests -q` | the GPU service's composition, without a GPU |

The site's design rules are in [DESIGN.md](DESIGN.md), the origin of every image in
[ASSETS.md](ASSETS.md). Marketing images are made with `scripts/marketing/render.ts`, which keeps
a ledger of Gemini spend and stops at its budget.

## Deploy (Vercel)

The full go-live guide, in French, is [docs/mise-en-ligne.md](docs/mise-en-ligne.md); check a
deployment from the outside with `npx tsx scripts/check-production.ts https://<domain>` (read-only)
and `/api/health`.

1. Import the repository in Vercel (framework preset: Next.js).
2. Add a Postgres database (Neon from the Vercel Marketplace, or Supabase) and a Blob store,
   both connected to the project.
3. Set the environment variables listed in `.env.example`.
4. Run `npx prisma migrate deploy && npx prisma db seed` once against the production database.
5. Point the Stripe webhook at `https://<domain>/api/webhooks/stripe` with the events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.

The daily jobs in `vercel.json` (`/api/cron/*`) require `CRON_SECRET`.

## Database changes

`prisma/migrations` starts from a single baseline matching `schema.prisma`. For a schema
change, edit `schema.prisma`, then run `npx tsx scripts/local-db.ts new <change>`: it writes the
migration and applies it to the local database. Commit it; production applies it with
`npx prisma migrate deploy` over the direct connection, by hand ([docs/mise-en-ligne.md](docs/mise-en-ligne.md)).
