# Refonte façon Florelis et perspective des rendus : plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the render prompt so the car sits square in the room, regenerate every site picture with it, and rebuild the public site and the auth pages on Florelis' "Croquis" layout in VirtuAuto's colours.

**Architecture:** The perspective fix lives in the product prompt (`buildBackgroundSwapPrompt`), so the site pictures, made by `scripts/marketing/render.ts` with that same prompt, show what customers get. The design is a port of Florelis' croquis components (`Verdia`, `git show origin/main:<path>`) re-tokened `as-*`; the hero drop zone keeps the photo in IndexedDB through sign-up and the editor opens it.

**Tech Stack:** Next.js 15.5 App Router, React 19, Tailwind 3.4, `next/font` (local Archivo 75 %, Inter, Architects Daughter), Gemini REST, Python (Pillow, NumPy, OpenCV), Playwright 1.66 (`channel: 'chrome'`), `node:assert` checks run by `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-14-refonte-florelis-design.md`

## Global Constraints

- Gemini: 2,00 € granted on 14/12 on top of the 4,30 € already in `scripts/marketing/gemini-ledger.json`; `render.ts` stops at 6,20 € (`BUDGET_EUR = 6.3`, `STOP_AT_EUR = 6.2`). Every call, test renders included, goes in the ledger.
- Database: local only (`localhost:54329/autostudio`). Never `prisma migrate dev|reset`, `db push`, `db seed`. No schema change in this plan.
- Never print or commit a secret; check env files by hostname only.
- Code comments in English; UI text, docs and commit messages in French, French typography (space before `:` `;` `?` `!`).
- No invented review, testimonial, founder's word, client logo or figure. None of: « hébergé en France/Europe », « HT », « Conçu en France », « Le plus choisi », « Recommandé » (use « Notre conseil »), invented response times, promo durations not written by the admin.
- Prices, credits and costs come from `getPublicPricing()` (`PricingConfig`, `AiFeature`), never hard-coded.
- Accessibility: one `h1` per page, visible focus, 44 px targets, AA contrast, `prefers-reduced-motion` respected; no horizontal overflow at 390 px.
- Out of scope: app layout (dashboard, editor, library, billing keep their layout), `src/app/api/*`, `credits.ts`, `fulfillment.ts`, Prisma schema.
- Palette (`as-*` tokens): ink `#15171A`, cream `#F2EFE6`, surface `#FFFFFF`, line `#DEDAD0`, muted `#4A4F57`, action `#F2A93B` (ink text on it), action-hover `#E0952A`, sand (light accent on ink) `#EBCB94`, amber text on light `#7A4505`.
- Fonts: titles Archivo 75 % width from Florelis' `archivo-75-latin.woff2` (OFL); body Inter; notes and captions Architects Daughter, never for a paragraph or a button.
- `npm run build` never runs while the user's `npm run dev` (port 3000) is up: they share `.next`.

## Review Focus

1. A HEIC photo dropped on the hero from Windows Chrome has an empty `file.type`: it must be accepted by its extension, as in the editor (Task 5, `check:photo-file`).
2. A visitor drops a photo, then signs in to an existing account instead of signing up: the editor must still open the photo (Task 5, `PendingUploadRedirect`; Task 10, e2e).
3. A photo dropped and abandoned must not open over a later visit: stale after 24 h, and read once (Task 5, `isFreshPending` test).
4. Private browsing where IndexedDB is unavailable: storing fails silently, sign-up goes on, the editor asks for the photo (Task 5, test in Node, where `indexedDB` is undefined).
5. A dropped file that is not an image, or over 20 MB: a French error under the zone, no navigation (Task 5 test on `validatePhotoFile`; Task 10 e2e).

---

### Task 1: Perspective in the product prompt

**Files:**
- Modify: `src/lib/carPrompts.ts` (`buildBackgroundSwapPrompt`)
- Create: `scripts/check-prompts.ts`; Modify: `package.json` (script `check:prompts`)
- Modify: `scripts/marketing/render.ts` (`BUDGET_EUR`, `STOP_AT_EUR`, comment), `scripts/marketing/compare_assets.py` (`TAGS`)

**Interfaces:**
- Produces: `buildBackgroundSwapPrompt(characteristics?: string): string` (unchanged signature); render tag `p` (then `p2`, `p3` for redraws) for renders made with the new prompt.

- [ ] **Step 1: Write the failing check** `scripts/check-prompts.ts` (node:assert, no network):

```ts
const p = buildBackgroundSwapPrompt()
assert.ok(!/Match the lighting and perspective of IMAGE 2/i.test(p))      // the contradiction is gone
assert.match(p, /IMAGE 2 shows the PLACE/i)                              // the place, not the framing
assert.match(p, /camera (position|height)[^.]*IMAGE 1/i)                 // rebuilt from IMAGE 1's camera
assert.match(p, /horizon/i)
assert.match(p, /parallel or perpendicular/i)                             // car square to a main wall or the glass front
assert.match(p, /vanishing point/i)                                       // floor and wall lines converge with the car's lines
assert.match(p, /every wheel|all four wheels|each wheel/i)                // wheels on the floor, contact shadow under each
assert.match(p, /pixel-identical/i)                                       // the vehicle rules are kept
assert.match(buildBackgroundSwapPrompt('fond plus clair'), /"fond plus clair"/)
```

- [ ] **Step 2: Run** `npx tsx scripts/check-prompts.ts`. Expected: AssertionError on the first assertion.
- [ ] **Step 3: Rewrite `buildBackgroundSwapPrompt`.** Keep IMAGE 1/IMAGE 2, the user characteristics, the vehicle constraints and the output line. Replace SCENE and MOOD with: IMAGE 2 shows the place (materials, light, architecture), not a framing to copy; rebuild that place as photographed from IMAGE 1's camera (height, lens, horizon line, tilt); lay the room out so the car is parked square: its length parallel or perpendicular to a main wall or the glass front; floor joints, wall bases and ceiling lines run to the same vanishing points as the car's own lines (sills and roof for its length, bumpers and headlights for its width); all four wheels on the floor, a soft contact shadow under each, reflection on a glossy floor. Light matched to the room.
- [ ] **Step 4: Run** `npx tsx scripts/check-prompts.ts` then `npx tsc --noEmit`. Expected: `OK`, no type error.
- [ ] **Step 5: Budget and tags.** `render.ts`: `BUDGET_EUR = 6.3`, `STOP_AT_EUR = 6.2`, comment « +2,00 € le 14/12/2026 (perspective et refonte) ». `compare_assets.py`: `TAGS = ["p", "p2", "p3"]` with a comment: renders of the 14/12 prompt only. Run `npx tsx scripts/marketing/render.ts --spent`. Expected: `4.300 EUR estimés sur 6.3 EUR`.
- [ ] **Step 6: Commit** `src/lib/carPrompts.ts scripts/check-prompts.ts package.json scripts/marketing/render.ts scripts/marketing/compare_assets.py`: « Rendus : la voiture garée droite dans la pièce, vue depuis l'appareil de la photo ».

### Task 2: Perspective trials (gate before any regeneration)

**Files:** scratchpad only; ledger `scripts/marketing/gemini-ledger.json`.

**Interfaces:**
- Consumes: Task 1 prompt, `render.ts <car> <decor> --size=2K --tag=p`, `--decor-file=` for the dealer's own background.

- [ ] **Step 1: Three renders.** `citadine showroom-nuit`, `sportive showroom-lumiere`, `coupe` on the custom showroom (`--decor-file=scripts/marketing/demo/showroom.jpg`, decor name `custom`). Expected: 3 PNGs in `scripts/marketing/renders/`, ledger at 4,45 €.
- [ ] **Step 2: Contact sheet.** In the scratchpad, for each car: current site image (`public/renders/<car>/<decor>.webp`, or `public/compare/custom/rendu.webp`) beside the new render, with the floor joints and wall bases traced by eye on a 2× crop. Read every crop.
- [ ] **Step 3: Decide.** Pass if, on all three: car length parallel or perpendicular to a main wall or the glass front; floor lines converging with the sills; four wheels on the floor with a contact shadow; car unchanged (`compare_assets.py` alignment, no logo or text added). Two out of three: one redraw `p2` of the failing one. Otherwise switch to approach B (empty room re-projected from IMAGE 1's camera, then the render) and repeat Steps 1–3 for 0,30 € at most.
- [ ] **Step 4: Report** to the user in one short message: the contact sheet path, the verdict, the spend. Go on without waiting unless the verdict is a failure of both A and B.

### Task 3: Every site picture redone

**Files:**
- Modify: `public/compare/<car>/*`, `public/renders/<car>/*` (5 cars), `public/compare/custom/*`, `public/features/{generation,retouche,votre-fond-logo}.webp`, `public/guides/images/*`, `public/blog/images/*`, `public/styles/*` written by `site_images.py`
- Modify: `scripts/marketing/site_images.py` (add the blog images and the retouch split so they can be rebuilt), `ASSETS.md`, ledger

**Interfaces:**
- Consumes: tag `p` renders named `<car>__<decor>__gemini-nano-banana-2.1__p.png`.
- Produces: the same public paths as today (no component changes needed for the pictures).

- [ ] **Step 1: Renders.** 19 car renders at 2K: `citadine`, `sportive`, `suv`, `berline` on the 4 decors, `coupe` on `showroom-nuit`, `showroom-lumiere`, `studio-blanc` (minus the trial ones already done). Then `python scripts/marketing/compare_assets.py coupe suv berline sportive citadine`. Expected: each render « kept » or reported; a refused one gets one redraw `p2`, then is left out and `ASSETS.md` says so.
- [ ] **Step 2: Read each one at zoom** (2× crop of the car's base and the room's nearest wall): same gate as Task 2 Step 3. Redraw at most 4 in total.
- [ ] **Step 3: Custom demo.** `custom` render already done in Task 2 → `public/compare/custom/rendu{,-sm}.webp`; logo with `npx tsx scripts/marketing/demo/apply-logo.ts <render> scripts/marketing/demo/logo-votre-garage.png public/features/votre-fond-logo.webp`.
- [ ] **Step 4: Retouch.** `render.ts <citadine showroom-lumiere p render> retouche --retouch="Rends la lumière plus chaude et plus douce, comme en fin de journée" --tag=r`; `site_images.py` builds `features/retouche.webp` (render left, retouch right, as today).
- [ ] **Step 5: Composites.** Add to `site_images.py` a `BLOG` table: for each of the 10 images in `public/blog/images/`, the same car, decor and kind (photo, render, or half-and-half on an amber rule) as the current file, read by eye, at 1200 × 630. Run `python scripts/marketing/site_images.py`. Expected: every file rewritten, sizes unchanged.
- [ ] **Step 6: Check.** `npx tsx scripts/marketing/render.ts --spent` ≤ 6,20 €. `ASSETS.md`: dates, prompt of 14/12, any render left out. Look at every rewritten image once.
- [ ] **Step 7: Commit** pictures, `site_images.py`, `ASSETS.md`, ledger: « Images : tous les rendus refaits avec la voiture droite dans la pièce ».

### Task 4: Tokens, fonts, header and footer

**Files:**
- Create: `src/lib/archivo-75-latin.woff2` (from `Verdia` `origin/main:src/app/[locale]/(marketing)/_components/archivo-75-latin.woff2`, binary copy with `git show > file`)
- Modify: `src/lib/fonts.ts` (`localFont` Archivo 75 %, `adjustFontFallback: false`, fallback `'Archivo Condensed Fallback'` declared in `globals.css`; `Architects_Daughter` from `next/font/google`, variable `--font-hand`; Inter kept)
- Modify: `tailwind.config.ts` (`colors.as.*` from Global Constraints, `fontFamily.hand`), `src/app/globals.css` (`body` cream, `section-y`, `page-container`, focus ring ink on cream / sand on ink)
- Modify: `src/components/site/SiteHeader.tsx` (cream bar, ink links, amber « Essai gratuit », mobile menu kept), `src/components/site/SiteFooter.tsx` (ink, link columns: Produit, Ressources, Société, Légal — only existing routes)

**Interfaces:**
- Produces: Tailwind classes `bg-as-ink`, `bg-as-cream`, `text-as-muted`, `border-as-line`, `bg-as-action`, `hover:bg-as-action-hover`, `text-as-sand`, `text-as-amber`, `font-display`, `font-hand`; CSS variable `--font-hand`.

- [ ] **Step 1:** Copy the font, write the tokens and fonts. Run `npx tsc --noEmit` and `npm run lint`. Expected: clean.
- [ ] **Step 2:** Rewrite header and footer. Keep every `TrackedLink` `ctaId` and the cookie settings link.
- [ ] **Step 3:** Screenshots of `/` and `/pricing` at 1440 and 390 (`shot.mjs`): header and footer read, no overflow, focus ring visible on Tab.
- [ ] **Step 4: Commit**: « Charte : papier crème, encre graphite, titres étroits et notes manuscrites ».

### Task 5: A photo dropped before the account

**Files:**
- Create: `src/lib/photo-file.ts`, `src/lib/pending-upload.ts`, `scripts/check-photo-file.ts`; Modify: `package.json` (`check:photo-file`)
- Modify: `src/app/app/editor/EditorClient.tsx` (use `validatePhotoFile`, open the pending photo once on mount), `src/app/(auth)/signup/page.tsx` (to `/app/editor` when a photo waits), Create: `src/app/app/_components/PendingUploadRedirect.tsx` (port), Modify: `src/app/app/page.tsx` (render it)

**Interfaces:**
- Produces:
  - `photo-file.ts`: `MAX_PHOTO_MB = 20`; `PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'`; `validatePhotoFile(f: { name: string; type: string; size: number }): string | null` (the editor's French messages, unchanged).
  - `pending-upload.ts` (browser only, every function resolves, never throws): `putPendingUpload(file: File): Promise<boolean>`, `hasPendingUpload(): Promise<boolean>`, `takePendingUpload(): Promise<File | null>` (deleted as read), `isFreshPending(value: unknown, now?: number): boolean` (24 h). Own database `autostudio`, store `pending`, key `landing:upload`.

- [ ] **Step 1: Write the failing check** `scripts/check-photo-file.ts`:

```ts
assert.equal(validatePhotoFile({ name: 'IMG_1.HEIC', type: '', size: 3e6 }), null)
assert.equal(validatePhotoFile({ name: 'a.jpg', type: 'image/jpeg', size: 20 * 1024 * 1024 }), null)
assert.match(validatePhotoFile({ name: 'a.jpg', type: 'image/jpeg', size: 20 * 1024 * 1024 + 1 })!, /limite est de 20 Mo/)
assert.match(validatePhotoFile({ name: 'devis.pdf', type: 'application/pdf', size: 1e5 })!, /n'est pas une image/)
const blob = new Blob(['x'])
assert.equal(isFreshPending({ file: blob, name: 'a.jpg', type: 'image/jpeg', at: 0 }, 24 * 3600e3 - 1), true)
assert.equal(isFreshPending({ file: blob, name: 'a.jpg', type: 'image/jpeg', at: 0 }, 24 * 3600e3), false)
assert.equal(isFreshPending(undefined), false)
assert.equal(await putPendingUpload(new File(['x'], 'a.jpg')), false)   // Node: no indexedDB, no throw
assert.equal(await takePendingUpload(), null)
```

- [ ] **Step 2: Run** `npx tsx scripts/check-photo-file.ts`. Expected: fails, modules missing.
- [ ] **Step 3: Implement** both modules (port of Florelis' `editor-draft.ts` pending part, photo only, no PDF); `EditorClient` drops its own `validateImageFile` and constants for `photo-file.ts`, and in a mount effect calls `takePendingUpload()` then `addFiles([file])`.
- [ ] **Step 4: Run** `npx tsx scripts/check-photo-file.ts`, `npx tsc --noEmit`, `npm run lint`. Expected: `OK`, clean.
- [ ] **Step 5: Signup and dashboard.** Signup: after `signIn` succeeds, `router.push((await hasPendingUpload()) ? '/app/editor' : '/check-email')`. Dashboard renders `<PendingUploadRedirect />` (to `/app/editor` when a photo waits), which covers sign-in and the verification link.
- [ ] **Step 6: Commit**: « Accueil : la photo déposée attend l'inscription et s'ouvre dans l'éditeur ».

### Task 6: Croquis components

**Files:**
- Create: `src/components/croquis/HandArrow.tsx`, `src/components/croquis/Annotated.tsx`, `src/components/croquis/HeroPhotoDrop.tsx` (ports from `Verdia` `origin/main:src/app/[locale]/(marketing)/_components/croquis/`)

**Interfaces:**
- Consumes: Task 4 tokens, Task 5 `validatePhotoFile`, `PHOTO_ACCEPT`, `putPendingUpload`.
- Produces:
  - `HandArrow({ dir: 'downLeft' | 'right' | 'down' | 'upRight', className?: string })`, decorative (`aria-hidden`).
  - `Annotated({ src: string; srcSet?: string; before: { src: string; srcSet?: string }; alt: string; beforeAlt: string; notes: { x: number; y: number; label: string }[]; sizes: string; className?: string })`: numbered discs at `x`/`y` (% of the picture), pen lines to white labels on `lg`, a numbered legend below `lg`, a button « Voir la photo d'origine » / « Voir le rendu » with `aria-pressed`.
  - `HeroPhotoDrop({ className?: string })`: labels fixed in French (« Déposez la photo d'une voiture », « ou choisissez-la sur votre appareil », « JPG, PNG ou HEIC, 20 Mo au plus »), stores the file and goes to `/signup`; tracks `CTA_CLICKED` with `ctaId: 'hero_drop'`; error in `role="alert"`.

- [ ] **Step 1:** Port the three components to `as-*` tokens and the interfaces above; `lucide-react` icons as today.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint`. Expected: clean.
- [ ] **Step 3: Commit**: « Composants croquis : flèches au stylo, rendu annoté, zone de dépôt ».

### Task 7: Home page

**Files:**
- Modify: `src/app/[locale]/(marketing)/page.tsx`
- Create in `_home/`: `Hero.tsx`, `ThreeSteps.tsx`, `AnnotatedRender.tsx`, `TargetedRetouch.tsx`, `TwoExamples.tsx`, `OwnBackground.tsx`, `GuidesTeaser.tsx`, `FinalCall.tsx`
- Modify: `BatchGrid.tsx`, `BatchCalculator.tsx`, `home-faq.ts` (kept), `src/components/site/{BeforeAfter,PricingPlans,Faq,Section}.tsx` (restyled, same props)
- Delete from the home: `ProblemPairs`, `Showcase`, `Features` (moved in Task 8), `HeroDemo` (replaced by `Hero`)

**Interfaces:**
- Consumes: Tasks 4–6; `getPublicPricing()`; `BeforeAfter` existing props; `comparePicture()` from `src/lib/showcase.ts`.

- [ ] **Step 1: Sections in the spec's order** (spec « Accueil », items 1–7). Fixed copy:
  - h1 « Vos photos de parc, en photos de showroom. »; proof under the drop zone: « {freeRenders} rendus offerts chaque mois · sans carte bancaire · crédit rendu si le rendu échoue » built from `PricingConfig`; link « Ou commencer sans photo » → `/signup`.
  - Annotated render: citadine `showroom-lumiere`, 4 notes (sol recréé et reflet, ombre de contact, carrosserie et jantes d'origine, plaque d'origine), placed on what the new render shows; table « Ce qui change, ce qui ne bouge pas ».
  - Two examples: sportive `showroom-nuit`, suv `studio-blanc`, hand captions (voiture, décor); link « Voir les 5 voitures sur les 4 décors » → `/features#exemples`.
  - Testimonials only through `getPublicTestimonials()` when it returns items; no founder's word.
- [ ] **Step 2:** Keep `LandingViewedTracker`, every `TrackedLink` `ctaId`, FAQ JSON-LD, metadata, `revalidate = 60`. Hero comparator images `priority`; below-the-fold images lazy.
- [ ] **Step 3:** `npx tsc --noEmit`, `npm run lint`, then `npx playwright test e2e/site.spec.ts`. Expected: green (one `h1`, no console error, no overflow, trial button above the fold, comparator by keyboard, anchors under the header).
- [ ] **Step 4:** Screenshots 1440 / 390, read whole page. Commit: « Accueil sur le modèle croquis : dépôt de photo, trois temps, rendu annoté ».

### Task 8: Other public pages and auth pages

**Files:**
- Modify: `src/components/site/{PageIntro,Article,CtaBand,Testimonials}.tsx`, every page under `src/app/[locale]/(marketing)/` (pricing, features, about, contact, book-a-demo, help, changelog, guide, guides, blog, legal, unsubscribe), `src/components/legal/LegalPageLayout.tsx`, `src/components/{blog,guide}/*`
- Modify: `src/app/(auth)/layout.tsx` and its pages (cream, condensed title, before/after on the right with a hand caption)
- Modify: `src/app/[locale]/(marketing)/features/page.tsx`: adds `ProblemPairs`, `Showcase` (`id="exemples"`) and `Features` moved from the home

- [ ] **Step 1:** Restyle pages with the shared chrome; no copy loses a fact, no route changes, metadata unchanged.
- [ ] **Step 2:** `npx playwright test e2e/site.spec.ts`. Expected: green on every page.
- [ ] **Step 3:** Screenshots of each page type at 1440 / 390, read. Commit: « Pages publiques et connexion sur la nouvelle charte ».

### Task 9: App colours

**Files:**
- Modify: `src/components/AppLayoutClient.tsx`, `src/app/app/**` hard-coded colours only (background, text, primary button) → `as-*`

- [ ] **Step 1:** Swap colours, no class that changes size, spacing or layout.
- [ ] **Step 2:** `git diff --stat` shows only colour classes in `src/app/app`; screenshots of dashboard, editor, library, billing at 1440 / 390 match today's layout.
- [ ] **Step 3: Commit**: « Application : couleurs de la nouvelle charte, mise en page inchangée ».

### Task 10: Tests and checks

**Files:**
- Create: `e2e/depot.spec.ts`; Modify: `e2e/site.spec.ts` if a selector moved

- [ ] **Step 1: Write the e2e** `e2e/depot.spec.ts` (on the local database, no render):
  - `photo déposée → inscription → photo dans l'éditeur`: `setInputFiles` on the hero's file input with `e2e/fixtures/voiture.jpg`; expect URL `/signup`; sign up a `parcours-…@autostudio.local` user; expect `/app/editor` and one preview image.
  - `photo déposée → connexion à un compte existant → éditeur`: same drop, then `/signin` with a user created by the helper; expect `/app/editor` with the preview.
  - `fichier refusé`: a `.pdf` → `role=alert` with « n'est pas une image », URL still `/`.
- [ ] **Step 2: Run** `npx playwright test e2e/depot.spec.ts`. Expected: 3 passed (written after Task 5–7, so it must pass now; if not, fix the code, not the test).
- [ ] **Step 3: Full checks**: `npx tsc --noEmit`, `npm run lint`, `npm run check:watchdog`, `check:vehicle-protection`, `check:photo-check`, `check:safe-callback`, `check:fulfillment`, `check:prompts`, `check:photo-file`, `python -m pytest services/vehicle-protection/tests -q`, `E2E_RENDER=1 npm run test:e2e` once (≈ 0,06 €, in the ledger). Expected: all green.
- [ ] **Step 4:** Lighthouse mobile of `/` (`lh2.mjs`, 3 runs): accessibility ≥ 95, performance not below today's 86. `npm run build` when port 3000 is free, otherwise say so in the report.
- [ ] **Step 5: Commit** tests and ledger: « Tests : dépôt de photo sur l'accueil jusqu'à l'éditeur ».

### Task 11: Docs, review, delivery

**Files:** `DESIGN.md`, `CLAUDE.md` (commands `check:prompts`, `check:photo-file`, `croquis/`), `README.md` (tests table), `specs/` untouched.

- [ ] **Step 1:** Update the docs. Commit: « Documentation : charte croquis, perspective des rendus, nouveaux contrôles ».
- [ ] **Step 2:** One whole-branch review (`code-review`, high), then fix what holds; re-run Task 10 Step 3 if code changed.
- [ ] **Step 3:** `git fetch`, fast-forward `main` to `refonte/florelis`, `git push origin main`. Report in French: what changed, the trials' verdict, spend, what could not be tested.
