import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { collectErrors, creditsOf, deleteAccount, query, refuseCookies } from './helpers'

// The full-screen film, one screen per question, on a phone: from the pictures to the downloaded
// file, then a free correction, a failure that gives the credits back, and the sheet that never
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
const step = (name: string) => page.getByRole('navigation', { name: 'Étapes de la vidéo' }).getByRole('button', { name })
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
  await page.goto('/signin?callbackUrl=/app/video/studio')
  await refuseCookies(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/\/app\/video\/studio/, { timeout: 60_000 })
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

test('les photos se rangent seules, la voiture est demandée ensuite', async () => {
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled()
  for (const name of ['Écran et console centrale', 'Profil droit', 'Face avant', '3/4 avant gauche']) await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('button', { name: '3/4 avant gauche', exact: true })).toContainText('1')
  await expect(page.getByRole('button', { name: 'Écran et console centrale', exact: true })).toContainText('4')
  await expect(page.getByText('Il manque une vue : arrière.')).toBeVisible()
  await shot('1-photos')
  await next()
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled()
  await page.getByRole('combobox', { name: 'Marque' }).selectOption('Nissan')
  await page.getByRole('combobox', { name: 'Modèle' }).selectOption('X-Trail')
  await page.getByRole('combobox', { name: 'Année' }).selectOption('2023')
  await page.getByLabel('Kilométrage').fill('18 500 km')
  await page.getByLabel('Prix').fill('38 900 €')
  await shot('2-voiture')
  await next()
})

test('les textes, les mouvements et un détail annoté', async () => {
  await page.route('**/api/presentation-video/text', route => route.fulfill({ json: { known: true, lines: LINES } }))
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  await expect(page.getByLabel('Phrase de l’image 4')).toHaveValue(LINES[3])
  // One sentence asked again leaves the others as they are.
  await page.getByLabel('Phrase de l’image 1').fill('Le X-Trail, prêt à partir.')
  await page.getByRole('button', { name: 'Proposer une autre phrase' }).nth(1).click()
  await expect(page.getByLabel('Phrase de l’image 1')).toHaveValue('Le X-Trail, prêt à partir.')
  await expect(page.getByRole('switch', { name: 'Afficher le prix' })).toBeChecked()
  await shot('3-textes')
  await next()
  await page.getByRole('button', { name: 'Image 2 : Face avant' }).click()
  await page.getByRole('button', { name: 'Placer le détail sur la photo' }).click({ position: { x: 240, y: 120 } })
  await page.getByLabel('Annotation').fill('Signature lumineuse')
  await page.getByRole('radio', { name: /^Travelling/ }).check({ force: true })
  await shot('4-images')
  await next()
  await shot('5-son')
  await next()
  await expect(page.getByText('6 crédits').first()).toBeVisible()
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
  expect(input).toMatchObject({ template: 'signature', captions: true, voice: true, price: 38900, format: 'vertical' })
  expect(input.lines[1].settings).toMatchObject({ move: 'travelling', note: 'Signature lumineuse' })
  await shot('7-resultat')
})

test('changer le format et un mouvement : refait sans crédit', async () => {
  test.setTimeout(300_000)
  await step('Images').click()
  await page.getByRole('radio', { name: /^Fixe/ }).check({ force: true })
  await step('Destination').click()
  await page.getByRole('radio', { name: /Facebook/ }).check({ force: true })
  await expect(page.getByText('Gratuit').first()).toBeVisible()
  await page.getByRole('button', { name: 'Refaire la vidéo' }).click()
  await expect(page.getByText(/refaites-la gratuitement : 4 corrections/)).toBeVisible({ timeout: 280_000 })
  expect(await total()).toBe(6)
  expect(await films()).toHaveLength(2)
})

test('le film se rouvre depuis son adresse, avec ses réglages', async () => {
  const made = await films()
  await page.goto(`/app/video?correct=${made[1].id}`)
  await expect(page).toHaveURL(/\/app\/video\/studio\?correct=/)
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

test('sur un grand écran, rien ne déborde', async () => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/app/video/studio')
  await step('Images').click()
  await shot('grand-ecran-images')
  await step('Destination').click()
  await shot('grand-ecran-destination')
  expect(errors).toEqual([])
})
