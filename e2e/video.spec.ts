import path from 'node:path'
import bcrypt from 'bcryptjs'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { collectErrors, creditsOf, deleteAccount, query, refuseCookies } from './helpers'

// The presentation video, from the library to the downloaded file, on a phone: photos picked, a text
// about the car, credits taken once, given back when the video fails. The videos are really made (by
// ffmpeg, on this machine); only what comes from Gemini is played, the text here and the voice in fake-speech.cjs, so nothing is spent.
test.describe.configure({ mode: 'serial' })

const email = `video-${Date.now()}@autostudio.local`
const password = 'Video-2026'
const id = (name: string) => `e2e-video-${name}-${email}`
let page: Page
let errors: string[]
let workspace: string

async function addRender(name: string, url: string, view: string, decor = 'studio-blanc') {
  await query(
    `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "generationInput", "createdAt", "updatedAt")
     VALUES ($1, $2, 'car-direct-upload', $3, $3, 'ENHANCED', $5, '["gemini_background_swap"]', $4, NOW(), NOW())`,
    [id(name), workspace, url, JSON.stringify({ roomView: view }), decor],
  )
}
const photo = (view: string) => page.getByRole('button', { name: new RegExp(`^${view}, `) })
const total = async () => { const { monthly, bonus } = await creditsOf(email); return monthly + bonus }
const createButton = () => page.getByRole('button', { name: /^Créer la vidéo/ })

test.beforeAll(async ({ browser }) => {
  workspace = id('ws')
  const user = id('user')
  await query(`INSERT INTO "User" (id, email, name, password, phone, "emailVerified", "updatedAt") VALUES ($1, $2, 'Camille Vidéo', $3, '0612345678', NOW(), NOW())`, [user, email, await bcrypt.hash(password, 10)])
  await query(`INSERT INTO "Workspace" (id, name, slug, "monthlyCredits", "bonusCredits", "renewalDate", "updatedAt") VALUES ($1, 'Garage Vidéo', $1, 2, 10, NOW() + interval '1 month', NOW())`, [workspace])
  await query(`INSERT INTO "WorkspaceMember" (id, "workspaceId", "userId", role) VALUES ($1, $2, $3, 'OWNER')`, [id('member'), workspace, user])
  for (const [file, view] of [['studio-blanc', 'trois-quarts-avant-droit'], ['studio-noir', 'profil-gauche'], ['showroom-nuit', 'avant']]) {
    const jpeg = await sharp(path.join(__dirname, '..', 'public', 'compare', 'suv', `${file}-md.webp`)).jpeg().toBuffer()
    await addRender(view, `data:image/jpeg;base64,${jpeg.toString('base64')}`, view)
  }
  // The same car in another place, older than the others.
  const [{ url }] = await query<{ url: string }>(`SELECT "enhancedUrl" AS url FROM "Photo" WHERE id = $1`, [id('avant')])
  await addRender('ailleurs', url, 'arriere', 'showroom-nuit')
  await query(`UPDATE "Photo" SET "createdAt" = NOW() - interval '1 day' WHERE id = $1`, [id('ailleurs')])
  page = await browser.newPage()
  errors = collectErrors(page)
  await page.goto('/signin?callbackUrl=/app/library')
  await refuseCookies(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/\/app\/library/, { timeout: 60_000 })
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

test('depuis « Mes rendus » : les photos choisies arrivent dans l’ordre', async () => {
  await page.getByRole('button', { name: 'Télécharger plusieurs rendus' }).click()
  const cards = page.locator('main .grid > button')
  await cards.nth(2).click()
  await cards.nth(0).click()
  await page.getByRole('link', { name: 'Créer une vidéo' }).click()
  await expect(page).toHaveURL(/\/app\/video\?photos=/)
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(2, { timeout: 60_000 })
  await expect(photo('3/4 avant droit')).toContainText('1')
  await expect(photo('Face avant')).toContainText('2')
  await expect(createButton()).toContainText('5 crédits')
  // Nothing on the page runs past the phone's edge.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test('depuis le générateur : les rendus d’un lot mènent à la vidéo, déjà choisis', async () => {
  // The renders themselves are played: two of this account's, one per photo sent.
  const made = [id('profil-gauche'), id('avant')]
  await page.route('**/api/background-swap', async route => {
    const photoId = made.shift()!
    const [{ url }] = await query<{ url: string }>(`SELECT "enhancedUrl" AS url FROM "Photo" WHERE id = $1`, [photoId])
    await route.fulfill({ json: { results: [{ index: 0, photoId, enhancedUrl: url }] } })
  })
  await page.goto('/app/editor')
  const file = path.join(__dirname, 'fixtures', 'voiture.jpg')
  await page.locator('input[type="file"][multiple]').setInputFiles([file, file])
  await page.getByRole('button', { name: /^Générer/ }).last().click()
  await page.getByRole('link', { name: 'Créer une vidéo' }).click({ timeout: 60_000 })
  await expect(page).toHaveURL(/\/app\/video\?photos=/)
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(2)
  await page.goto(`/app/video?photos=${id('trois-quarts-avant-droit')},${id('avant')}`)
})

test('un seul décor par vidéo : en changer vide la sélection', async () => {
  await expect(photo('Face arrière')).toHaveCount(0)
  await page.getByRole('button', { name: /^Showroom/ }).click()
  await expect(photo('Face arrière')).toBeVisible()
  await expect(photo('Face avant')).toHaveCount(0)
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(0)
  await createButton().click()
  await expect(page.getByRole('alert').filter({ hasText: 'au moins une photo' })).toBeVisible()
  // The server holds the same rule.
  const res = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), id('ailleurs')], format: 'square', renderId: `r${'d'.repeat(32)}` } })
  expect(res.status()).toBe(400)
  expect(await total()).toBe(12)
  // Arriving with both keeps the first one's decor, and says so.
  await page.goto(`/app/video?photos=${id('trois-quarts-avant-droit')},${id('ailleurs')},${id('avant')}`)
  await expect(page.getByText('La vidéo garde un seul décor')).toBeVisible()
  await expect(photo('Face avant')).toContainText('2')
  await photo('Profil gauche').click()
})

test('le texte : marque, modèle, année, proposé puis modifié, 25 secondes au plus', async () => {
  await page.getByLabel('Ajouter un texte sur la vidéo').check()
  await expect(createButton()).toContainText('6 crédits')
  await expect(page.getByLabel('Modèle', { exact: true })).toBeDisabled()
  await page.getByLabel('Marque', { exact: true }).selectOption('Land Rover')
  await page.getByLabel('Modèle', { exact: true }).selectOption('Range Rover')
  await page.getByLabel('Année', { exact: true }).selectOption('2019')

  await page.route('**/api/presentation-video/text', async route => {
    expect(route.request().postDataJSON()).toEqual({ vehicle: { make: 'Land Rover', model: 'Range Rover', year: 2019 }, locale: 'fr' })
    await route.fulfill({ json: { text: 'Le Range Rover de 2019, grand SUV à cinq portes.\nEssence, diesel ou hybride rechargeable.' } })
  })
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  const text = page.getByLabel('Texte affiché')
  await expect(text).toHaveValue(/grand SUV/)

  await expect(page.getByLabel('Lire le texte à voix haute')).toBeChecked()
  await text.fill('Une phrase de plus sur cette voiture et son équipement. '.repeat(9))
  await expect(page.getByText('Ce texte dure plus de 25 secondes. Raccourcissez-le.').first()).toBeVisible()
  await createButton().click()
  await expect(page.getByRole('alert').filter({ hasText: '25 secondes' })).toBeVisible()
  expect(await total()).toBe(12)
  await text.fill('Le Range Rover de 2019, grand SUV à cinq portes.\nBoîte automatique à huit rapports.')
})

test('la vidéo est créée, 6 crédits débités une fois, le fichier se télécharge', async () => {
  test.setTimeout(240_000)
  await createButton().click()
  await expect(page.getByRole('button', { name: 'Création de la vidéo…' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Votre vidéo est prête' })).toBeVisible({ timeout: 200_000 })
  expect(await total()).toBe(6)

  // Playable, at the right size and length.
  const video = page.locator('video')
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30_000 }).toBeGreaterThanOrEqual(2)
  const film = await video.evaluate((v: HTMLVideoElement) => ({ width: v.videoWidth, height: v.videoHeight, seconds: v.duration }))
  expect([film.width, film.height]).toEqual([1080, 1920])
  expect(film.seconds).toBeGreaterThanOrEqual(14.9)
  expect(film.seconds).toBeLessThanOrEqual(25.1)

  // It is heard: music in the file, and a player that is not muted.
  await expect(page.getByLabel('Ajouter une musique à la vidéo')).toBeChecked()
  expect(await video.evaluate((v: HTMLVideoElement) => !v.muted && !v.paused)).toBe(true)
  await expect.poll(() => video.evaluate((v: HTMLVideoElement & { webkitAudioDecodedByteCount: number }) => v.webkitAudioDecodedByteCount)).toBeGreaterThan(0)

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger la vidéo' }).click()
  expect((await download).suggestedFilename()).toBe('autostudio-video-land-rover-range-rover-2019.mp4')

  const [row] = await query<{ tools: string[]; input: { text: string; voice: boolean; seconds: number; vehicle: { model: string }; photoIds: string[] } }>(
    `SELECT "toolsUsed" AS tools, "generationInput" AS input FROM "Photo" WHERE "workspaceId" = $1 AND "toolsUsed"::text LIKE '%presentation_video%'`, [workspace])
  expect(row.input.vehicle.model).toBe('Range Rover')
  // As long as the voice, which lasts 8.5 s, with its margins, but never under fifteen seconds.
  expect(row.input.voice).toBe(true)
  expect(row.input.seconds).toBeGreaterThanOrEqual(14.9)
  expect(row.input.photoIds).toEqual([id('trois-quarts-avant-droit'), id('avant'), id('profil-gauche')])
})

test('la même demande envoyée deux fois : une seule vidéo, un seul débit', async () => {
  const [{ id: made }] = await query<{ id: string }>(`SELECT id FROM "Photo" WHERE "workspaceId" = $1 AND "toolsUsed"::text LIKE '%presentation_video%'`, [workspace])
  const again = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), id('profil-gauche')], format: 'square', renderId: made } })
  expect((await again.json()).results[0].photoId).toBe(made)
  expect(await total()).toBe(6)
})

test('une vidéo qui échoue rend ses crédits', async () => {
  await addRender('cassee', 'data:image/jpeg;base64,AAAA', 'arriere')
  const res = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), id('cassee')], format: 'square', renderId: `r${'0123456789abcdef'.repeat(2)}` } })
  expect(res.status()).toBe(500)
  expect(await total()).toBe(6)
  const ledger = await query<{ sum: string }>(`SELECT SUM(delta) AS sum FROM "CreditTransaction" WHERE "workspaceId" = $1`, [workspace])
  expect(Number(ledger[0].sum)).toBe(-6)
  await query(`DELETE FROM "Photo" WHERE id = $1`, [id('cassee')])
})

test('la photo d’un autre garage est refusée', async () => {
  const [other] = await query<{ id: string }>(`SELECT id FROM "Photo" WHERE "workspaceId" <> $1 AND status = 'ENHANCED' LIMIT 1`, [workspace])
  const res = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), other?.id ?? 'inconnue'], format: 'square', renderId: `r${'f'.repeat(32)}` } })
  expect(res.status()).toBe(404)
  expect(await total()).toBe(6)
})

test('plus assez de crédits : c’est dit avant de lancer, et le travail est gardé', async () => {
  await query(`UPDATE "Workspace" SET "monthlyCredits" = 0, "bonusCredits" = 1 WHERE id = $1`, [workspace])
  await page.goto('/app/video')
  // The form comes back as it was left: photos, text and vehicle.
  await expect(page.getByLabel('Texte affiché')).toHaveValue(/huit rapports/)
  await expect(page.getByLabel('Modèle', { exact: true })).toHaveValue('Range Rover')
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(3)
  await createButton().click()
  await expect(page.getByText('Il vous faut 6 crédits pour cette action, il vous en reste 1.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Obtenir des crédits/ })).toHaveAttribute('href', /billing/)
  // The server says no as well.
  const res = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), id('profil-gauche')], format: 'square', renderId: `r${'e'.repeat(32)}` } })
  expect(res.status()).toBe(402)
  expect(await total()).toBe(1)
})

test('la vidéo est dans « Mes rendus » et s’y lit', async () => {
  await page.goto('/app/library')
  await page.locator('main .grid > button').filter({ hasText: 'Vidéo de présentation', hasNotText: 'Échec' }).click()
  await expect(page.locator('video')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Télécharger' })).toHaveAttribute('download', /\.mp4$/)
  await expect(page.getByRole('button', { name: 'Kit marketing' })).toHaveCount(0)
  // The refused and failed requests above were made on purpose, outside the page.
  expect(errors).toEqual([])
})
