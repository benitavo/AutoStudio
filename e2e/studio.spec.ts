import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { collectErrors, creditsOf, deleteAccount, query, refuseCookies } from './helpers'

// The one journey for photos and video, one screen per question, on a phone: what for, what to turn on,
// the pictures, then the downloaded file, photos alone or with their film, then a free correction, a failure that gives the credits back, and the sheet that never
// shows an empty field. The films are really drawn (ffmpeg, on this machine); the text, the voice
// and the car's place are played (fake-speech.cjs), so nothing is spent. E2E_SHOTS: a folder where
// each screen is saved.
test.describe.configure({ mode: 'serial' })

const email = `studio-${Date.now()}@virtuauto.local`
const password = 'Studio-2026'
const id = (name: string) => `e2e-studio-${name}-${email}`
const CAR = path.join(__dirname, '..', 'scripts', 'marketing', 'sources', 'x-trail')
const LINES = ['Voici le Nissan X-Trail de 2023.', 'Une signature lumineuse nette.', 'Un profil de grand SUV familial.', 'Tout est à portée de main.']
let page: Page
let errors: string[]
let workspace: string

const total = async () => { const { monthly, bonus } = await creditsOf(email); return monthly + bonus }
const next = () => page.getByRole('button', { name: 'Continuer' }).click()
const step = (name: string) => page.getByRole('navigation', { name: 'Étapes' }).getByRole('button', { name })
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const shot = async (name: string) => {
  expect(await overflow()).toBeLessThanOrEqual(0)
  if (!process.env.E2E_SHOTS) return
  mkdirSync(process.env.E2E_SHOTS, { recursive: true })
  await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) })
}
async function addPhoto(name: string, file: Buffer, view: string, interior = false) {
  await query(
    `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "generationInput", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $4, 'ENHANCED', $5, $6, $7, NOW(), NOW())`,
    [id(name), workspace, interior ? 'interior-photo' : 'car-direct-upload', `data:image/jpeg;base64,${file.toString('base64')}`, interior ? 'Photo d’intérieur' : 'studio-blanc',
      interior ? '["interior_photo"]' : '["gemini_background_swap"]', JSON.stringify(interior ? { interior: true, asIs: true, shot: view } : { roomView: view })],
  )
}
type Input = { template: string; captions: boolean; price: number | null; voice: boolean; format: string; photoIds: string[]; lines: { settings: { move: string; note: string } }[] }
const films = () => query<{ id: string; input: Input }>(`SELECT id, "generationInput" AS input FROM "Photo" WHERE "workspaceId" = $1 AND status = 'ENHANCED' AND "toolsUsed"::text LIKE '%presentation_video%' ORDER BY "createdAt"`, [workspace])

test.beforeAll(async ({ browser }) => {
  workspace = id('ws')
  const user = id('user')
  await query(`INSERT INTO "User" (id, email, name, password, phone, "emailVerified", "updatedAt") VALUES ($1, $2, 'Camille Studio', $3, '0612345678', NOW(), NOW())`, [user, email, await bcrypt.hash(password, 10)])
  await query(`INSERT INTO "Workspace" (id, name, slug, "monthlyCredits", "bonusCredits", "renewalDate", "updatedAt") VALUES ($1, 'Garage Studio', $1, 2, 10, NOW() + interval '1 month', NOW())`, [workspace])
  await query(`INSERT INTO "WorkspaceMember" (id, "workspaceId", "userId", role) VALUES ($1, $2, $3, 'OWNER')`, [id('member'), workspace, user])
  for (const [file, view] of [['1-trois-quarts-avant-gauche', 'trois-quarts-avant-gauche'], ['2-avant', 'avant'], ['3-profil-droit', 'profil-droit'], ['6-console-centrale', 'console-centrale']]) {
    await addPhoto(view, await sharp(readFileSync(path.join(CAR, `${file}.jpg`))).resize(1200).jpeg().toBuffer(), view, view === 'console-centrale')
  }
  page = await browser.newPage()
  page.setDefaultTimeout(20_000)
  errors = collectErrors(page)
  await page.goto('/signin?callbackUrl=/app/create')
  await refuseCookies(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/^[^?]*\/app\/create/, { timeout: 60_000 })
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

const option = (name: string) => page.getByRole('switch', { name, exact: true })

test('un seul chemin : l’objectif, puis ce que l’on active ; les étapes suivent', async () => {
  const names = () => page.getByRole('navigation', { name: 'Étapes' }).getByRole('button').allTextContents()
  await expect(page.getByRole('radio', { name: /^Publier sur les réseaux/ })).toBeChecked()
  expect((await names()).map(n => n.replace(/^\d/, ''))).toEqual(['Projet', 'Options', 'Photos', 'Voiture', 'Textes', 'Images', 'Résumé'])
  await shot('01-projet')
  await page.getByRole('radio', { name: /^Refaire mes photos/ }).press('Space')
  expect((await names()).map(n => n.replace(/^\d/, ''))).toEqual(['Projet', 'Options', 'Photos', 'Téléchargement'])
  await expect(page.getByRole('radiogroup', { name: 'Durée de la vidéo' })).toBeHidden()
  await page.getByRole('radio', { name: /^Publier sur les réseaux/ }).press('Space')
  await page.getByRole('radio', { name: 'Location' }).press('Space')
  await page.getByRole('radio', { name: '60 s' }).press('Space')
  await next()
  // Neither a new background nor a video: there is nothing to make.
  await option('Remplacer le fond').press('Space')
  await expect(page.getByRole('group', { name: 'Décor de l’extérieur' })).toBeHidden()
  await option('Créer la vidéo').press('Space')
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled()
  await option('Créer la vidéo').press('Space')
  await option('Voix').press('Space')
  await option('Textes à l’écran').press('Space')
  expect(await names()).not.toContain('5Textes')
  await expect(step('Textes')).toBeHidden()
  await option('Textes à l’écran').press('Space')
  await option('Voix').press('Space')
  await option('Remplacer le fond').press('Space')
  await page.getByRole('radio', { name: /^Énergique/ }).press('Space')
  for (const id of ['calme', 'elegante', 'energique', 'cinema']) expect((await page.request.get(`/music/${id}.m4a`)).ok()).toBe(true)
  await shot('02-options')
  await page.getByRole('switch', { name: 'Ma marque' }).scrollIntoViewIfNeeded()
  await shot('02-options-bas')
  await next()
})

test('les photos se rangent seules, la voiture est demandée ensuite', async () => {
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled()
  for (const name of ['Écran et console centrale', 'Profil droit', 'Face avant', '3/4 avant gauche']) await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('button', { name: '3/4 avant gauche', exact: true })).toContainText('1')
  await expect(page.getByRole('button', { name: 'Écran et console centrale', exact: true })).toContainText('4')
  await expect(page.getByText('Il manque une vue : arrière.')).toBeVisible()
  await expect(page.getByText('Pour 60 secondes, ajoutez des images : avec 4')).toBeVisible()
  await shot('1-photos')
  await next()
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled()
  await page.getByRole('button', { name: 'Choisir dans les listes' }).click()
  await page.getByRole('combobox', { name: 'Marque' }).selectOption('Nissan')
  await page.getByRole('combobox', { name: 'Modèle', exact: true }).selectOption('X-Trail')
  await page.getByRole('combobox', { name: 'Année' }).selectOption('2023')
  await page.getByRole('textbox', { name: 'Kilométrage' }).fill('18 500 km')
  await page.getByRole('textbox', { name: 'Prix' }).fill('38 900 €')
  await expect(page.getByRole('switch', { name: 'Afficher le prix' })).toBeChecked()
  await shot('2-voiture')
  await next()
})

test('les textes, les mouvements et un détail annoté', async () => {
  await page.route('**/api/presentation-video/text', route => route.fulfill({ json: { known: true, lines: LINES, cover: 'X-Trail, prêt à partir' } }))
  const asked = page.waitForRequest('**/api/presentation-video/text')
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  expect((await asked).postDataJSON()).toMatchObject({ business: 'location', length: '30' })
  await expect(page.getByLabel('Phrase de l’image 4')).toHaveValue(LINES[3])
  // One sentence asked again leaves the others as they are.
  await page.getByLabel('Phrase de l’image 1').fill('Le X-Trail, prêt à partir.')
  await page.getByRole('button', { name: 'Proposer une autre phrase' }).nth(1).click()
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue('Le X-Trail, prêt à partir.')
  await shot('3-textes')
  await next()
  await page.getByRole('button', { name: 'Image 2 : Face avant' }).click()
  await page.getByRole('button', { name: 'Placer le détail sur la photo' }).click({ position: { x: 240, y: 120 } })
  await page.getByLabel('Annotation').fill('Signature lumineuse')
  await page.getByRole('radio', { name: /^Travelling/ }).press('Space')
  await shot('4-images')
  await next()
  await expect(page.getByText('Vidéo : 6 crédits')).toBeVisible()
  // The cover is ready, with the words the writer proposed.
  await expect(page.getByLabel('Titre de la couverture')).toHaveValue('X-Trail, prêt à partir')
  await shot('6-destination')
})

test('le film est créé, 6 crédits débités une fois, puis téléchargé', async () => {
  test.setTimeout(300_000)
  await page.getByRole('button', { name: 'Créer la vidéo' }).click()
  await expect(page.getByRole('heading', { name: 'Votre vidéo est prête' })).toBeVisible({ timeout: 280_000 })
  expect(await total()).toBe(6)
  const video = page.locator('video')
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30_000 }).toBeGreaterThanOrEqual(2)
  const film = await video.evaluate((v: HTMLVideoElement) => ({ width: v.videoWidth, height: v.videoHeight, seconds: v.duration }))
  expect([film.width, film.height]).toEqual([1080, 1920])
  expect(film.seconds).toBeLessThanOrEqual(35.1)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger la vidéo' }).click()
  expect((await download).suggestedFilename()).toBe('virtuauto-video-nissan-x-trail-2023.mp4')
  const [{ input }] = await films()
  expect(input).toMatchObject({ template: 'signature', captions: true, voice: true, price: 38900, format: 'vertical', musicId: 'energique', brand: true, length: '30' })
  expect(input.lines[1].settings).toMatchObject({ move: 'travelling', note: 'Signature lumineuse' })
  await shot('7-resultat')
})

test('changer le format et un mouvement : refait sans crédit', async () => {
  test.setTimeout(300_000)
  await step('Images').click()
  await page.getByRole('radio', { name: /^Fixe/ }).press('Space')
  await step('Résumé').click()
  await page.getByRole('radio', { name: /Facebook/ }).press('Space')
  await expect(page.getByText('Gratuit').first()).toBeVisible()
  await page.getByRole('button', { name: 'Refaire la vidéo' }).click()
  await expect(page.getByText(/refaites-la gratuitement : 4 corrections/)).toBeVisible({ timeout: 280_000 })
  expect(await total()).toBe(6)
  expect(await films()).toHaveLength(2)
})

test('le film se rouvre depuis son adresse, avec ses réglages', async () => {
  const made = await films()
  await page.goto(`/app/video?correct=${made[1].id}`)
  await expect(page).toHaveURL(/\/app\/create\?correct=/)
  await step('Textes').click()
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue('Le X-Trail, prêt à partir.')
  await step('Images').click()
  await page.getByRole('button', { name: 'Image 2 : Face avant' }).click()
  await expect(page.getByLabel('Annotation')).toHaveValue('Signature lumineuse')
})

test('un film qui échoue rend ses crédits, un solde trop bas est refusé', async () => {
  await addPhoto('cassee', Buffer.from('not a picture'), 'arriere')
  const ask = (photo: string, letter: string) => page.request.post('/api/presentation-video', { data: {
    template: 'signature', format: 'square', music: true, voice: false, captions: false, sheet: true, vehicle: { make: 'Nissan', model: 'X-Trail', year: 2023 },
    lines: [{ photoId: id('avant'), view: 'avant', text: '' }, { photoId: id(photo), view: 'arriere', text: '' }], renderId: `r${letter.repeat(32)}`,
  } })
  expect((await ask('cassee', 'a')).status()).toBe(500)
  expect(await total()).toBe(6)
  await query(`UPDATE "Workspace" SET "monthlyCredits" = 0, "bonusCredits" = 1 WHERE id = $1`, [workspace])
  expect((await ask('profil-droit', 'b')).status()).toBe(402)
  expect(await total()).toBe(1)
  await query(`DELETE FROM "Photo" WHERE id = $1`, [id('cassee')])
})

const file = (name: string, source: string) => ({ name, mimeType: 'image/jpeg', buffer: readFileSync(path.join(CAR, `${source}.jpg`)) })
const add = () => page.getByRole('region', { name: 'Ajouter des photos' })
let renders: { slug: string; view?: string }[] = []

test('des photos déposées reçoivent le même décor, l’intérieur reste tel quel, une image se refait seule', async () => {
  await query(`UPDATE "Workspace" SET "monthlyCredits" = 0, "bonusCredits" = 30 WHERE id = $1`, [workspace])
  renders = []
  const made = await sharp(path.join(CAR, '2-avant.jpg')).resize(800).jpeg().toBuffer()
  // The render itself is played: the row is written as the route writes it.
  await page.route('**/api/background-swap', async route => {
    const { images: [image], backgroundSlug } = route.request().postDataJSON()
    renders.push({ slug: backgroundSlug, view: image.view })
    const url = `data:image/jpeg;base64,${made.toString('base64')}`
    await query(
      `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "generationInput", "createdAt", "updatedAt")
       VALUES ($1, $2, 'car-direct-upload', $3, $3, 'ENHANCED', $4, '["gemini_background_swap"]', $5, NOW(), NOW())`, [image.renderId, workspace, url, backgroundSlug, JSON.stringify({ roomView: image.view })])
    await route.fulfill({ json: { results: [{ index: 0, photoId: image.renderId, enhancedUrl: url, view: image.view }] } })
  })
  await page.evaluate(() => localStorage.removeItem('virtuauto-studio-draft'))
  await page.goto('/app/create')
  await step('Options').click()
  await page.getByRole('group', { name: 'Décor de l’extérieur' }).getByRole('button', { name: 'Hall sur jardin' }).click()
  await next()
  await add().locator('input[type=file][multiple]').setInputFiles([file('1-trois-quarts-avant-gauche.jpg', '1-trois-quarts-avant-gauche'), file('2-avant.jpg', '2-avant'), file('interieur-3-console-centrale.jpg', '6-console-centrale')])
  await expect(add().getByRole('button', { name: 'Préparer 3 photos · 2 crédits' })).toBeVisible()
  await shot('8-ajout-photos')
  await add().getByRole('button', { name: /^Préparer/ }).click()
  await expect(add().getByRole('img', { name: /^Photo \d/ })).toHaveCount(0, { timeout: 60_000 })
  expect(renders.map(r => r.view).sort()).toEqual(['avant', 'trois-quarts-avant-gauche'])
  expect(new Set(renders.map(r => r.slug))).toEqual(new Set(['hall-jardin']))
  await expect(page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Hall sur jardin' })).toHaveAttribute('aria-pressed', 'true')
  await step('Images').click()
  await expect(page.getByRole('button', { name: /^Image \d : / })).toHaveCount(3)
  await page.getByLabel('Annotation').isVisible()
  await page.getByRole('button', { name: 'Refaire cette image · 1 crédit' }).click()
  await expect(page.getByRole('button', { name: 'Reprendre l’autre version' })).toBeVisible({ timeout: 30_000 })
  expect(renders).toHaveLength(3)
  await expect(page.getByRole('button', { name: /^Image \d : / })).toHaveCount(3)
  await page.getByRole('button', { name: 'Reprendre l’autre version' }).click()
  await expect(page.getByRole('button', { name: 'Reprendre l’autre version' })).toBeVisible()
  await shot('9-refaire-image')
})

test('sans changer le fond, les photos sont gardées gratuitement et rangées selon leur côté', async () => {
  const start = await total()
  await step('Photos').click()
  await add().locator('input[type=file][multiple]').setInputFiles([file('IMG_2041.jpg', '3-profil-droit')])
  await step('Options').click()
  await option('Remplacer le fond').press('Space')
  await step('Photos').click()
  await add().getByRole('button', { name: 'Ajouter 1 photo · gratuit' }).click()
  await expect(page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Photo d’origine' })).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Profil droit', exact: true })).toContainText('1')
  expect(await total()).toBe(start)
  const [kept] = await query<{ tools: string[]; input: { roomView: string } }>(`SELECT "toolsUsed" AS tools, "generationInput" AS input FROM "Photo" WHERE "workspaceId" = $1 AND "toolsUsed"::text LIKE '%original_photo%'`, [workspace])
  expect(kept.input.roomView).toBe('profil-droit')
})

test('la voiture se cherche en un champ, une voiture absente s’ajoute une fois', async () => {
  await step('Voiture').click()
  const search = page.getByRole('combobox', { name: 'Modèle de la voiture' })
  await search.fill('clio 2019')
  await search.press('Enter')
  await expect(page.getByRole('combobox', { name: 'Marque' })).toHaveValue('Renault')
  await expect(page.getByRole('combobox', { name: 'Modèle', exact: true })).toHaveValue('Clio')
  await expect(page.getByRole('combobox', { name: 'Année' })).toHaveValue('2019')
  await search.fill('Renault Fusée 2022')
  await shot('10-recherche')
  await page.getByRole('option', { name: 'Ajouter ce modèle' }).click()
  const form = page.getByRole('group', { name: 'Ajouter ce modèle' })
  await expect(form.getByLabel('Modèle')).toHaveValue('Fusée')
  await form.getByLabel('Motorisation').fill('E-Tech 200')
  await form.getByLabel('Carburant').selectOption('Hybride')
  await form.getByLabel('Boîte').selectOption('Automatique')
  await shot('11-ajouter-modele')
  await form.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByLabel('Motorisation')).toHaveValue('E-Tech 200')
  await expect(page.getByLabel('Carburant')).toHaveValue('Hybride')
  const again = await page.request.post('/api/car-models', { data: { make: 'RENAULT', model: 'fusee', year: 2022, engine: 'e-tech 200' } })
  expect(again.ok()).toBe(true)
  expect(await query(`SELECT id FROM "CarModel" WHERE "workspaceId" = $1`, [workspace])).toHaveLength(1)
  await search.fill('fusee')
  await expect(page.getByRole('option').first()).toContainText('Ajoutée par vous')
  await search.press('Escape')
})

test('la vidéo commencée se retrouve depuis l’accueil, même après avoir fermé l’onglet', async () => {
  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/app')
  const card = page.getByRole('region', { name: 'Vidéo commencée' })
  await expect(card).toContainText('Renault Fusée')
  await shot('0-accueil-espace')
  await card.getByRole('link', { name: 'Reprendre' }).click()
  await expect(page.getByText('Votre projet commencé est repris.')).toBeVisible()
  await expect(page.getByLabel('Motorisation')).toHaveValue('E-Tech 200')
})

test('voix, durée et couverture suivent dans le film, puis la page de la voiture et le film suivant', async () => {
  test.setTimeout(300_000)
  await page.getByRole('textbox', { name: 'Prix' }).fill('15 500')
  await step('Photos').click()
  await page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Hall sur jardin' }).click()
  for (const name of ['Face avant', '3/4 avant gauche']) await page.getByRole('button', { name, exact: true }).first().click()
  const count = await page.getByRole('button', { pressed: true }).count()
  expect(count).toBeGreaterThan(2)
  await step('Projet').click()
  await page.getByLabel('Langue de la vidéo').selectOption('es')
  await page.getByRole('radio', { name: '15 s' }).press('Space')
  await step('Textes').click()
  await page.getByRole('radio', { name: /^Vendeur/ }).press('Space')
  await page.route('**/api/presentation-video/text', route => route.fulfill({ json: { known: true, lines: LINES } }))
  const asked = page.waitForRequest('**/api/presentation-video/text')
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  expect((await asked).postDataJSON()).toMatchObject({ style: 'vendeur', locale: 'es', template: 'signature' })
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue(LINES[0])
  await shot('12-styles')
  await step('Options').click()
  await page.getByRole('radio', { name: 'Femme, ton assuré' }).press('Space')
  await page.getByRole('radio', { name: 'Douce' }).press('Space')
  await shot('13-son')
  await option('Couverture créée par IA').press('Space')
  await step('Résumé').click()
  await page.getByLabel('Titre de la couverture').fill('Fusée prête à partir')
  // The scene is played, as the route writes it; the film itself is drawn with it.
  const drawn: { cover?: boolean; photoId?: string }[] = []
  const night = await sharp(path.join(CAR, '2-avant.jpg')).resize(1000).modulate({ brightness: 0.45 }).jpeg().toBuffer()
  await page.route('**/api/retouch', async route => {
    drawn.push(route.request().postDataJSON())
    const url = `data:image/jpeg;base64,${night.toString('base64')}`
    await query(
      `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "createdAt", "updatedAt")
       VALUES ($1, $2, 'car-retouche', $3, $3, 'ENHANCED', 'Couverture de vidéo', '["gemini_cover"]', NOW(), NOW())`, [id('couverture'), workspace, url])
    await route.fulfill({ json: { photoId: id('couverture'), enhancedUrl: url } })
  })
  await expect(page.getByText('Vidéo : 7 crédits')).toBeVisible()
  await page.getByRole('button', { name: 'La créer · 1 crédit' }).click()
  await expect(page.getByText('Votre couverture créée par IA')).toBeVisible()
  expect(drawn).toMatchObject([{ cover: true }])
  await expect(page.getByText('Vidéo : 6 crédits')).toBeVisible()
  await shot('14-couverture')
  await page.getByRole('button', { name: 'Créer la vidéo' }).click()
  await expect(page.getByRole('heading', { name: 'Votre vidéo est prête' })).toBeVisible({ timeout: 280_000 })
  const { input } = (await films()).at(-1)!
  expect(input).toMatchObject({ voiceId: 'Kore', musicLevel: 'douce', length: '15', cover: { title: 'Fusée prête à partir', photoId: id('couverture') } })
  expect((input as unknown as { seconds: number }).seconds).toBeLessThanOrEqual(15.1)
  const cover = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger la couverture' }).click()
  expect((await cover).suggestedFilename()).toBe('virtuauto-couverture-renault-fusee-2022.jpg')
  await shot('15-resultat')
  await page.getByRole('button', { name: 'Dupliquer pour une autre voiture' }).click()
  await expect(page.getByRole('heading', { name: 'Votre vidéo est prête' })).toBeHidden()
  await step('Options').click()
  await expect(page.getByRole('radio', { name: 'Femme, ton assuré' })).toBeChecked()
  await step('Voiture').click()
  await expect(page.getByRole('combobox', { name: 'Marque' })).toBeHidden()
  // The film opened again: its car's page takes the pictures and the film.
  await page.goto(`/app/video?correct=${(await films()).at(-1)!.id}`)
  await step('Options').click()
  await expect(page.getByRole('radio', { name: 'Femme, ton assuré' })).toBeChecked()
  await step('Résumé').click()
  await expect(page.getByLabel('Titre de la couverture')).toHaveValue('Fusée prête à partir')
  // The cover drawn is still there: nothing more to pay.
  await expect(page.getByText('Votre couverture créée par IA')).toBeVisible()
  await expect(page.getByText('Gratuit').first()).toBeVisible()
  await step('Projet').click()
  await page.getByRole('radio', { name: 'Auto' }).press('Space')
  await step('Résumé').click()
  await page.getByRole('button', { name: 'Refaire la vidéo' }).click()
  await page.getByRole('button', { name: 'Créer la page de la voiture' }).click({ timeout: 280_000 })
  await expect(page).toHaveURL(/\/app\/vehicles\/[^/]+$/, { timeout: 60_000 })
  const [car] = await query<{ id: string; price: string; engine: string }>(`SELECT id, price, engine FROM "Vehicle" WHERE "workspaceId" = $1`, [workspace])
  expect([Number(car.price), car.engine]).toEqual([15500, 'E-Tech 200'])
  expect(await query(`SELECT id FROM "Photo" WHERE "vehicleId" = $1 AND "toolsUsed"::text LIKE '%presentation_video%'`, [car.id])).toHaveLength(1)
})

test('sans vidéo : les photos seules, une retouche, puis tout le lot téléchargé', async () => {
  const start = (await films()).length
  await page.evaluate(() => localStorage.removeItem('virtuauto-studio-draft'))
  await page.goto('/app/create')
  // The choices of the last time come back, whatever is made this time.
  await expect(page.getByText('Vos réglages de la dernière fois sont repris.')).toBeVisible()
  await page.getByRole('radio', { name: /^Refaire mes photos/ }).press('Space')
  await next()
  await page.getByRole('group', { name: 'Décor de l’extérieur' }).getByRole('button', { name: 'Studio noir' }).click()
  await expect(option('Voix')).toBeHidden()
  await next()
  await add().locator('input[type=file][multiple]').setInputFiles([file('1-trois-quarts-avant-gauche.jpg', '1-trois-quarts-avant-gauche'), file('3-profil-droit.jpg', '3-profil-droit')])
  await add().getByRole('button', { name: 'Préparer 2 photos · 2 crédits' }).click()
  await expect(add().getByRole('img', { name: /^Photo \d/ })).toHaveCount(0, { timeout: 60_000 })
  await next()
  await expect(page.getByRole('heading', { name: 'Vos photos sont prêtes' })).toBeVisible()
  const other = id('retouche')
  await page.unroute('**/api/retouch')
  await page.route('**/api/retouch', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ instruction: 'Sol plus clair' })
    const url = `data:image/jpeg;base64,${(await sharp(path.join(CAR, '2-avant.jpg')).resize(600).jpeg().toBuffer()).toString('base64')}`
    await query(`INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "createdAt", "updatedAt")
       VALUES ($1, $2, 'car-retouche', $3, $3, 'ENHANCED', 'studio-noir', '["gemini_image_retouch"]', NOW(), NOW())`, [other, workspace, url])
    await route.fulfill({ json: { photoId: other, enhancedUrl: url } })
  })
  await page.getByLabel('Changer un détail de cette image').fill('Sol plus clair')
  await page.getByRole('button', { name: 'Retoucher · 1 crédit' }).click()
  await expect(page.getByRole('button', { name: 'Reprendre l’autre version' })).toBeVisible()
  await shot('16-photos-seules')
  const zip = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Tout télécharger' }).click()
  expect((await zip).suggestedFilename()).toMatch(/^virtuauto-rendus-.*\.zip$/)
  await expect.poll(async () => (await query<{ at: string | null }>(`SELECT "downloadedAt" AS at FROM "Photo" WHERE id = $1`, [other]))[0].at).not.toBeNull()
  expect(await films()).toHaveLength(start)
  // The same photos go on to a film without being made again.
  await page.getByRole('button', { name: /^En faire aussi une vidéo/ }).click()
  await expect(step('Voiture')).toHaveAttribute('aria-current', 'step')
  await step('Images').click()
  await expect(page.getByRole('button', { name: /^Image \d : / })).toHaveCount(2)
})

test('les anciennes adresses mènent au même chemin, le menu n’a qu’une entrée', async () => {
  for (const old of ['/app/video', '/app/video/studio']) {
    await page.goto(old)
    await expect(page).toHaveURL(/\/app\/create$/)
  }
  await page.goto(`/app/video/studio?photos=${id('avant')}`)
  await expect(page).toHaveURL(/\/app\/create\?photos=/)
  await page.goto('/app')
  await expect(page.locator('a[href^="/app/create"]').filter({ visible: true }).first()).toBeVisible()
  await expect(page.locator('a[href="/app/editor"], a[href^="/app/video"]')).toHaveCount(0)
})

test('la route de retouche garde ce que montre l’image, et refuse une photo d’un autre espace', async () => {
  const ask = (photoId: string) => page.request.post('/api/retouch', { data: { workspaceId: workspace, photoId, cover: true } })
  const before = await total()
  expect((await ask('photo-d-un-autre')).status()).toBe(400)
  // The image model does not answer here: the credit comes back.
  expect((await ask(id('avant'))).ok()).toBe(false)
  expect(await total()).toBe(before)
})

test('sur un grand écran, rien ne déborde', async () => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/app/create')
  await page.goto('/app/create')
  await page.getByRole('radio', { name: /^Publier sur les réseaux/ }).press('Space')
  await shot('grand-ecran-projet')
  await step('Options').click()
  await shot('grand-ecran-options')
  await step('Images').click()
  await shot('grand-ecran-images')
  await step('Résumé').click()
  await shot('grand-ecran-destination')
  expect(errors).toEqual([])
})
