import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { collectErrors, creditsOf, deleteAccount, query, refuseCookies, pickIn, ready } from './helpers'

// The one page for photos and video, on a phone: what for, the pictures, what to turn on, then one
// button and the downloaded file, photos alone or with their film, then a free correction, a failure that gives the credits back, and the sheet that never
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
/** Opens a folded part of the page. */
const unfold = async (id: string) => {
  const part = page.locator(`#creer-${id}`)
  if (!await part.evaluate((d: HTMLDetailsElement) => d.open)) await part.locator('summary').click()
  await expect(part).toHaveAttribute('open', '')
}
const at = (id: string) => page.locator(`#creer-${id}`)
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
  await ready(page)
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

const option = (name: string) => page.getByRole('switch', { name, exact: true })

test('une seule page : ce que l’on éteint n’est plus demandé', async () => {
  await expect(page.getByRole('navigation', { name: 'Étapes' })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: /^Publier sur les réseaux/ })).toBeChecked()
  for (const id of ['goal', 'photos', 'background', 'video', 'car', 'brand', 'words']) await expect(at(id)).toBeVisible()
  await shot('01-page')
  await page.getByRole('radio', { name: /^Refaire mes photos/ }).press('Space')
  for (const id of ['car', 'words', 'cover']) await expect(at(id)).toHaveCount(0)
  await expect(page.getByRole('radiogroup', { name: 'Durée de la vidéo' })).toBeHidden()
  await page.getByRole('radio', { name: /^Publier sur les réseaux/ }).press('Space')
  await page.getByRole('radio', { name: 'Location' }).press('Space')
  await page.getByRole('radio', { name: '60 s' }).press('Space')
  // Neither a new background nor a video: there is nothing to make.
  await option('Remplacer le fond').press('Space')
  await expect(page.getByRole('group', { name: 'Décor de l’extérieur' })).toBeHidden()
  await option('Créer la vidéo').press('Space')
  await page.getByRole('button', { name: 'Créer les photos' }).click()
  await expect(page.getByText('Activez le fond ou la vidéo pour continuer.').filter({ visible: true })).toBeVisible()
  await option('Créer la vidéo').press('Space')
  await option('Voix').press('Space')
  await option('Textes à l’écran').press('Space')
  await expect(at('words')).toHaveCount(0)
  await option('Textes à l’écran').press('Space')
  await option('Voix').press('Space')
  await option('Remplacer le fond').press('Space')
  await page.getByRole('radio', { name: /^Énergique/ }).press('Space')
  for (const id of ['calme', 'elegante', 'energique', 'cinema']) expect((await page.request.get(`/music/${id}.m4a`)).ok()).toBe(true)
  await shot('02-video')
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, 'telephone-page.png'), fullPage: true, scale: 'css' })
  // Nothing chosen yet: the button leads to what is missing.
  await page.getByRole('button', { name: 'Créer la vidéo' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Choisissez au moins une photo de la voiture.' })).toBeVisible()
})

test('partir d’images déjà faites : elles se rangent seules, puis la voiture', async () => {
  await unfold('library')
  for (const name of ['Écran et console centrale', 'Profil droit', 'Face avant', '3/4 avant gauche']) await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('button', { name: '3/4 avant gauche', exact: true })).toContainText('1')
  await expect(page.getByRole('button', { name: 'Écran et console centrale', exact: true })).toContainText('4')
  await expect(page.getByText('Il manque une vue : arrière.')).toBeVisible()
  await expect(page.getByText('Pour 60 secondes, ajoutez des images : avec 4')).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'Choisissez au moins une photo' })).toHaveCount(0)
  await shot('1-photos')
  await page.getByRole('button', { name: 'Créer la vidéo' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Choisissez la marque, le modèle et l’année.' })).toBeVisible()
  await page.getByRole('button', { name: 'Choisir dans les listes' }).click()
  await pickIn(page.getByRole('combobox', { name: 'Marque' }), 'Nissan')
  await pickIn(page.getByRole('combobox', { name: 'Modèle', exact: true }), 'X-Trail')
  await pickIn(page.getByRole('combobox', { name: 'Année' }), '2023')
  await page.getByRole('textbox', { name: 'Kilométrage' }).fill('18 500 km')
  await page.getByRole('textbox', { name: 'Prix' }).fill('38 900 €')
  await expect(page.getByRole('switch', { name: 'Afficher le prix' })).toBeChecked()
  await shot('2-voiture')
})

test('les textes, les mouvements et un détail annoté', async () => {
  await page.route('**/api/presentation-video/text', route => route.fulfill({ json: { known: true, lines: LINES, cover: 'X-Trail, prêt à partir' } }))
  await unfold('words')
  const asked = page.waitForRequest('**/api/presentation-video/text')
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  expect((await asked).postDataJSON()).toMatchObject({ business: 'location', length: '30' })
  await expect(page.getByLabel('Phrase de l’image 4')).toHaveValue(LINES[3])
  // One sentence asked again leaves the others as they are.
  await page.getByLabel('Phrase de l’image 1').fill('Le X-Trail, prêt à partir.')
  await page.getByRole('button', { name: 'Proposer une autre phrase' }).nth(1).click()
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue('Le X-Trail, prêt à partir.')
  await shot('3-textes')
  await unfold('pictures')
  await page.getByRole('button', { name: 'Image 2 : Face avant' }).click()
  await page.getByRole('button', { name: 'Placer le détail sur la photo' }).click({ position: { x: 240, y: 120 } })
  await page.getByLabel('Annotation').fill('Signature lumineuse')
  await page.getByRole('radio', { name: /^Travelling/ }).press('Space')
  await shot('4-images')
  await unfold('cover')
  await expect(page.getByText('Total : 6 crédits')).toBeVisible()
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
  await page.getByRole('radio', { name: /^Fixe/ }).press('Space')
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
  await unfold('words')
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue('Le X-Trail, prêt à partir.')
  await unfold('pictures')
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
  await page.getByRole('group', { name: 'Décor de l’extérieur' }).getByRole('button', { name: 'Hall sur jardin' }).click()
  await add().locator('input[type=file][multiple]').setInputFiles([file('1-trois-quarts-avant-gauche.jpg', '1-trois-quarts-avant-gauche'), file('2-avant.jpg', '2-avant'), file('interieur-3-console-centrale.jpg', '6-console-centrale')])
  await expect(add().getByRole('button', { name: 'Voir d’abord les photos · 2 crédits' })).toBeVisible()
  await expect(page.getByText('Total : 8 crédits')).toBeVisible()
  await shot('8-ajout-photos')
  await add().getByRole('button', { name: /^Voir d’abord/ }).click()
  await expect(add().getByRole('img', { name: /^Photo \d/ })).toHaveCount(0, { timeout: 60_000 })
  expect(renders.map(r => r.view).sort()).toEqual(['avant', 'trois-quarts-avant-gauche'])
  expect(new Set(renders.map(r => r.slug))).toEqual(new Set(['hall-jardin']))
  // The pictures of the video are shown on their own; the others stay folded away.
  await expect(page.getByRole('heading', { name: 'Les images de la vidéo' })).toBeVisible()
  await unfold('library')
  await expect(page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Hall sur jardin' })).toHaveAttribute('aria-pressed', 'true')
  await unfold('pictures')
  await expect(at('pictures').getByRole('button', { name: /^Image \d : / })).toHaveCount(3)
  await page.getByRole('button', { name: 'Refaire cette image · 1 crédit' }).click()
  await expect(page.getByRole('button', { name: 'Reprendre l’autre version' })).toBeVisible({ timeout: 30_000 })
  expect(renders).toHaveLength(3)
  await expect(at('pictures').getByRole('button', { name: /^Image \d : / })).toHaveCount(3)
  await page.getByRole('button', { name: 'Reprendre l’autre version' }).click()
  await expect(page.getByRole('button', { name: 'Reprendre l’autre version' })).toBeVisible()
  await shot('9-refaire-image')
})

test('sans changer le fond, les photos sont gardées gratuitement et rangées selon leur côté', async () => {
  const start = await total()
  await add().locator('input[type=file][multiple]').setInputFiles([file('IMG_2041.jpg', '3-profil-droit')])
  await option('Remplacer le fond').press('Space')
  await add().getByRole('button', { name: 'Voir d’abord les photos · gratuit' }).click()
  await expect(add().getByRole('img', { name: /^Photo \d/ })).toHaveCount(0, { timeout: 60_000 })
  await unfold('library')
  await expect(page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Photo d’origine' })).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Profil droit', exact: true })).toContainText('1')
  expect(await total()).toBe(start)
  const [kept] = await query<{ tools: string[]; input: { roomView: string } }>(`SELECT "toolsUsed" AS tools, "generationInput" AS input FROM "Photo" WHERE "workspaceId" = $1 AND "toolsUsed"::text LIKE '%original_photo%'`, [workspace])
  expect(kept.input.roomView).toBe('profil-droit')
})

test('la voiture se cherche en un champ, une voiture absente s’ajoute une fois', async () => {
  const search = page.getByRole('combobox', { name: 'Modèle de la voiture' })
  await search.fill('clio 2019')
  await search.press('Enter')
  await expect(page.getByRole('combobox', { name: 'Marque' })).toContainText('Renault')
  await expect(page.getByRole('combobox', { name: 'Modèle', exact: true })).toContainText('Clio')
  await expect(page.getByRole('combobox', { name: 'Année' })).toContainText('2019')
  await search.fill('Renault Fusée 2022')
  await shot('10-recherche')
  await page.getByRole('option', { name: 'Ajouter ce modèle' }).click()
  const form = page.getByRole('group', { name: 'Ajouter ce modèle' })
  await expect(form.getByLabel('Modèle')).toHaveValue('Fusée')
  await form.getByLabel('Motorisation').fill('E-Tech 200')
  await pickIn(form.getByRole('combobox', { name: 'Carburant' }), 'Hybride')
  await pickIn(form.getByRole('combobox', { name: 'Boîte' }), 'Automatique')
  await shot('11-ajouter-modele')
  await form.getByRole('button', { name: 'Ajouter', exact: true }).click()
  // Its own fields have the same names: gone first.
  await expect(form).toHaveCount(0)
  await expect(page.getByLabel('Motorisation')).toHaveValue('E-Tech 200')
  await expect(page.getByRole('combobox', { name: 'Carburant' })).toContainText('Hybride')
  const again = await page.request.post('/api/car-models', { data: { make: 'RENAULT', model: 'fusee', year: 2022, engine: 'e-tech 200' } })
  expect(again.ok()).toBe(true)
  expect(await query(`SELECT id FROM "CarModel" WHERE "workspaceId" = $1`, [workspace])).toHaveLength(1)
  await search.fill('fusee')
  await expect(at('car').getByRole('option').first()).toContainText('Ajoutée par vous')
  await search.press('Escape')
})

test('l’espace s’ouvre sur « Créer », où le projet commencé est repris', async () => {
  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/app')
  await expect(page).toHaveURL(/\/app\/create$/)
  await expect(page.getByText('Votre projet commencé est repris.')).toBeVisible()
  await expect(page.getByLabel('Motorisation')).toHaveValue('E-Tech 200')
})

test('voix, durée et couverture suivent dans le film, puis le film suivant', async () => {
  test.setTimeout(300_000)
  await page.getByRole('textbox', { name: 'Prix' }).fill('15 500')
  await unfold('library')
  await page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Hall sur jardin' }).click()
  for (const name of ['Face avant', '3/4 avant gauche']) await page.getByRole('button', { name, exact: true }).first().click()
  const count = await page.locator('#creer-library li [aria-pressed="true"]').count()
  expect(count).toBeGreaterThan(1)
  await pickIn(page.getByRole('combobox', { name: 'Langue de la vidéo' }), 'Español')
  await page.getByRole('radio', { name: '15 s' }).press('Space')
  await unfold('words')
  await page.getByRole('radio', { name: /^Vendeur/ }).press('Space')
  await page.route('**/api/presentation-video/text', route => route.fulfill({ json: { known: true, lines: LINES } }))
  const asked = page.waitForRequest('**/api/presentation-video/text')
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  expect((await asked).postDataJSON()).toMatchObject({ style: 'vendeur', locale: 'es', template: 'signature' })
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue(LINES[0])
  await shot('12-styles')
  await page.getByRole('radio', { name: 'Femme, ton assuré' }).press('Space')
  await page.getByRole('radio', { name: 'Douce' }).press('Space')
  await shot('13-son')
  await option('Couverture créée par IA').press('Space')
  await unfold('cover')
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
  await expect(page.getByText('Total : 7 crédits')).toBeVisible()
  await page.getByRole('button', { name: 'La créer · 1 crédit' }).click()
  await expect(page.getByText('Votre couverture créée par IA')).toBeVisible()
  expect(drawn).toMatchObject([{ cover: true }])
  await expect(page.getByText('Total : 6 crédits')).toBeVisible()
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
  await expect(page.getByRole('radio', { name: 'Femme, ton assuré' })).toBeChecked()
  await expect(page.getByRole('combobox', { name: 'Marque' })).toBeHidden()
  // The film opened again, with its settings.
  await page.goto(`/app/video?correct=${(await films()).at(-1)!.id}`)
  await expect(page.getByRole('radio', { name: 'Femme, ton assuré' })).toBeChecked()
  await unfold('cover')
  await expect(page.getByLabel('Titre de la couverture')).toHaveValue('Fusée prête à partir')
  // The cover drawn is still there: nothing more to pay.
  await expect(page.getByText('Votre couverture créée par IA')).toBeVisible()
  await expect(page.getByText('Gratuit').first()).toBeVisible()
})

test('d’une traite : deux photos déposées, un seul bouton, et la vidéo est faite', async () => {
  test.setTimeout(300_000)
  await page.evaluate(() => localStorage.clear())
  await page.goto('/app/create')
  const start = await total()
  const asks: unknown[] = []
  await page.unroute('**/api/presentation-video/text')
  await page.route('**/api/presentation-video/text', async route => { asks.push(route.request().postDataJSON()); await route.fulfill({ json: { known: true, lines: LINES.slice(0, 2) } }) })
  await add().locator('input[type=file][multiple]').setInputFiles([file('1-trois-quarts-avant-gauche.jpg', '1-trois-quarts-avant-gauche'), file('3-profil-droit.jpg', '3-profil-droit')])
  const search = page.getByRole('combobox', { name: 'Modèle de la voiture' })
  await search.fill('clio 2019')
  await search.press('Enter')
  await expect(page.getByText('Total : 8 crédits')).toBeVisible()
  await page.getByRole('button', { name: 'Tout créer' }).click()
  // The wait takes the place of the result, its steps told.
  const wait = page.getByRole('region', { name: 'Création en cours' })
  await expect(wait).toBeInViewport()
  await expect(wait.getByRole('listitem')).toHaveCount(3)
  await expect(wait.getByText('Montage de la vidéo')).toHaveAttribute('aria-current', 'step', { timeout: 60_000 })
  await shot('19-attente')
  await expect(page.getByRole('heading', { name: 'Votre vidéo est prête' })).toBeVisible({ timeout: 280_000 })
  expect(asks).toHaveLength(1)
  const { input } = (await films()).at(-1)!
  expect(input.lines).toHaveLength(2)
  expect(input).toMatchObject({ voice: true, captions: true })
  // The renders are played here, without their debit: the film and its text alone are charged.
  expect(await total()).toBe(start - 6)
})

test('chaque réglage de la vidéo part avec la demande', async () => {
  test.setTimeout(240_000)
  await page.evaluate(() => localStorage.removeItem('virtuauto-studio-draft'))
  await page.goto('/app/create')
  await unfold('library')
  // Enough of them for a film of 30 seconds.
  await page.getByRole('group', { name: 'Décor des images prêtes' }).getByRole('button', { name: 'Hall sur jardin' }).click()
  for (const name of ['Face avant', '3/4 avant gauche', 'Intérieur : console centrale']) {
    const tile = page.locator('#creer-library').getByRole('button', { name, exact: true }).first()
    if (await tile.count() && await tile.getAttribute('aria-pressed') === 'false') await tile.click()
  }
  expect(await page.locator('#creer-library li [aria-pressed="true"]').count()).toBeGreaterThan(1)
  const search = page.getByRole('combobox', { name: 'Modèle de la voiture' })
  await search.fill('clio 2019')
  await search.press('Enter')
  const sent: Record<string, unknown>[] = []
  await page.route('**/api/presentation-video', async route => { sent.push(route.request().postDataJSON()); await route.fulfill({ json: { error: 'La vidéo n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.' } }) })
  const music = ['Calme', 'Élégante', 'Énergique', 'Cinéma']
  const [level, voices] = [['Douce', 'Normale', 'Forte'], ['Homme, voix de reportage', 'Homme, ton ferme', 'Homme, ton enjoué', 'Femme, ton assuré', 'Femme, ton léger', 'Femme, voix jeune']]
  const languages: [string, string][] = [['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['it', 'Italiano'], ['de', 'Deutsch']]
  const lengths = ['auto', '15', 'auto', '15', 'auto', '15']
  const places: [string, string][] = [['Instagram Reel', 'vertical'], ['TikTok', 'vertical'], ['YouTube Short', 'vertical'], ['Facebook', 'square'], ['Annonce en ligne', 'landscape'], ['Page du véhicule', 'landscape']]
  for (let i = 0; i < 6; i++) {
    await page.getByRole('radio', { name: places[i][0], exact: true }).press('Space')
    await page.getByRole('radio', { name: lengths[i] === 'auto' ? 'Auto' : `${lengths[i]} s`, exact: true }).press('Space')
    await page.getByRole('radio', { name: voices[i], exact: true }).press('Space')
    await page.getByRole('radiogroup', { name: 'Musique' }).getByRole('radio', { name: new RegExp(`^${music[i % 4]}`) }).press('Space')
    await page.getByRole('radio', { name: level[i % 3], exact: true }).press('Space')
    await pickIn(page.getByRole('combobox', { name: 'Langue de la vidéo' }), languages[i][1])
    await page.getByRole('button', { name: 'Créer la vidéo' }).click()
    await expect.poll(() => sent.length).toBe(i + 1)
    await expect(page.getByRole('alert').filter({ hasText: 'aucun crédit' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Création en cours' })).toHaveCount(0)
    expect(sent[i]).toMatchObject({ format: places[i][1], length: lengths[i], locale: languages[i][0], voice: true, captions: true, music: true, musicId: ['calme', 'elegante', 'energique', 'cinema'][i % 4], musicLevel: ['douce', 'normale', 'forte'][i % 3] })
  }
  expect(new Set(sent.map(r => r.voiceId)).size).toBe(6)
  // Everything off: the pictures alone, without a word nor a sound.
  for (const name of ['Voix', 'Textes à l’écran', 'Musique']) await option(name).press('Space')
  await page.getByRole('button', { name: 'Créer la vidéo' }).click()
  await expect.poll(() => sent.length).toBe(7)
  expect(sent[6]).toMatchObject({ voice: false, captions: false, music: false })
  await page.unroute('**/api/presentation-video')
})

test('les listes : au clavier, à la première lettre, et jamais sous la barre du téléphone', async () => {
  await page.evaluate(() => localStorage.removeItem('virtuauto-studio-draft'))
  await page.goto('/app/create')
  const wide = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Choisir dans les listes' }).click()
  const make = page.getByRole('combobox', { name: 'Marque' })
  await make.focus()
  await page.keyboard.type('toy')
  await expect(page.getByRole('option', { name: 'Toyota' })).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(make).toContainText('Toyota')
  await expect(make).toBeFocused()
  const model = page.getByRole('combobox', { name: 'Modèle', exact: true })
  await model.press('ArrowDown')
  await page.keyboard.press('End')
  await expect(page.getByRole('option', { name: 'Autre modèle' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox', { name: 'Modèle' })).toHaveCount(0)
  await expect(model).toContainText('Choisir')
  // Low on the screen, it opens upwards, whole and above the bar with the price.
  const language = page.getByRole('combobox', { name: 'Langue de la vidéo' })
  await language.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - 640))
  await language.click()
  const list = (await page.getByRole('listbox', { name: 'Langue de la vidéo' }).boundingBox())!
  expect(list.y).toBeGreaterThan(0)
  expect(list.y + list.height).toBeLessThan((await language.boundingBox())!.y)
  await shot('20-liste-langue')
  await page.getByRole('heading', { name: 'Quel est votre objectif ?' }).dispatchEvent('pointerdown')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await page.setViewportSize(wide)
})

test('sans vidéo : les photos seules, une retouche, puis tout le lot téléchargé', async () => {
  const start = (await films()).length
  await page.evaluate(() => localStorage.removeItem('virtuauto-studio-draft'))
  await page.goto('/app/create')
  // The choices of the last time come back, whatever is made this time.
  await expect(page.getByText('Vos réglages de la dernière fois sont repris.')).toBeVisible()
  await page.getByRole('radio', { name: /^Refaire mes photos/ }).press('Space')
  await page.getByRole('group', { name: 'Décor de l’extérieur' }).getByRole('button', { name: 'Studio noir' }).click()
  await expect(option('Voix')).toBeHidden()
  await add().locator('input[type=file][multiple]').setInputFiles([file('1-trois-quarts-avant-gauche.jpg', '1-trois-quarts-avant-gauche'), file('3-profil-droit.jpg', '3-profil-droit')])
  await expect(page.getByText('Total : 2 crédits')).toBeVisible()
  await page.getByRole('button', { name: 'Créer les photos' }).click()
  await expect(add().getByRole('img', { name: /^Photo \d/ })).toHaveCount(0, { timeout: 60_000 })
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
  await expect(at('car')).toBeVisible()
  await unfold('pictures')
  await expect(at('pictures').getByRole('button', { name: /^Image \d : / })).toHaveCount(2)
})

test('les anciennes adresses mènent au même chemin, le menu n’a qu’une entrée', async () => {
  for (const old of ['/app/video', '/app/video/studio']) {
    await page.goto(old)
    await expect(page).toHaveURL(/\/app\/create$/)
  }
  await page.goto(`/app/video/studio?photos=${id('avant')}`)
  await expect(page).toHaveURL(/\/app\/create\?photos=/)
  await page.goto('/app/library')
  await expect(page.getByRole('heading', { name: 'Vos 3 derniers rendus' })).toBeVisible()
  await expect(page.getByText(/rendus depuis l’ouverture de votre compte/)).toBeVisible()
  await shot('17-rendus')
  await expect(page.locator('a[href^="/app/create"]').filter({ visible: true }).first()).toBeVisible()
  await expect(page.locator('a[href="/app/editor"], a[href^="/app/video"], a[href="/app"], a[href^="/app/vehicles"]')).toHaveCount(0)
  await page.getByRole('link', { name: 'Compte', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Mon compte' })).toContainText(email)
  await shot('18-compte')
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
  await expect(page.getByText('Votre projet commencé est repris.')).toBeVisible()
  await page.getByRole('radio', { name: /^Publier sur les réseaux/ }).press('Space')
  await shot('grand-ecran-haut')
  // The price and the button stay in sight all the way down.
  await at('brand').scrollIntoViewIfNeeded()
  await expect(page.getByRole('button', { name: /^(Tout créer|Créer la vidéo)$/ })).toBeInViewport()
  await shot('grand-ecran-bas')
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, 'grand-ecran-page.png'), fullPage: true, scale: 'css' })
  await page.goto('/app/library')
  await shot('grand-ecran-rendus')
  expect(errors).toEqual([])
})
