import { mkdirSync } from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { collectErrors, creditsOf, deleteAccount, query, refuseCookies, pickIn, ready } from './helpers'

// The presentation video, from the library to the downloaded file, on a phone: pictures picked
// outside and inside, put in the order of a road test, one sentence each, credits taken once, given
// back when the video fails. The videos are really made (by ffmpeg, on this machine); only what
// comes from Gemini is played, the text here, the voice and the car's place in fake-speech.cjs, so
// nothing is spent. E2E_SHOTS: a folder where the page is saved at 390 and 1440 px, to be looked at.
test.describe.configure({ mode: 'serial' })

const email = `video-${Date.now()}@virtuauto.local`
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
/** A picture of the outside, by its view; one of the inside, by its step. */
const photo = (view: string) => page.getByRole('button', { name: new RegExp(`^${view}, `) })
const inside = (step: string) => page.getByRole('button', { name: step, exact: true })
const viewOfLine = (n: number) => page.getByRole('combobox', { name: `Vue de l’image ${n}` })
const sentenceOf = (n: number) => page.getByLabel(`Phrase de l’image ${n}`)
const total = async () => { const { monthly, bonus } = await creditsOf(email); return monthly + bonus }
const createButton = () => page.getByRole('button', { name: /^Créer la vidéo/ })
const shot = async (name: string) => {
  if (!process.env.E2E_SHOTS) return
  mkdirSync(process.env.E2E_SHOTS, { recursive: true })
  await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`), fullPage: true })
}
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test.beforeAll(async ({ browser }) => {
  workspace = id('ws')
  const user = id('user')
  await query(`INSERT INTO "User" (id, email, name, password, phone, "emailVerified", "updatedAt") VALUES ($1, $2, 'Camille Vidéo', $3, '0612345678', NOW(), NOW())`, [user, email, await bcrypt.hash(password, 10)])
  await query(`INSERT INTO "Workspace" (id, name, slug, "monthlyCredits", "bonusCredits", "renewalDate", "updatedAt") VALUES ($1, 'Garage Vidéo', $1, 2, 10, NOW() + interval '1 month', NOW())`, [workspace])
  await query(`INSERT INTO "WorkspaceMember" (id, "workspaceId", "userId", role) VALUES ($1, $2, $3, 'OWNER')`, [id('member'), workspace, user])
  // A photo of the cockpit kept as it is (« Garder pour la vidéo »), older than the renders.
  const cabin = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#3a3d42' } })
    .composite([{ input: await sharp({ create: { width: 900, height: 420, channels: 3, background: '#9a9184' } }).png().toBuffer(), left: 350, top: 700 }])
    .jpeg().toBuffer()
  await query(
    `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "generationInput", "createdAt", "updatedAt")
     VALUES ($1, $2, 'interior-photo', $3, $3, 'ENHANCED', 'Photo d’intérieur', '["interior_photo"]', $4, NOW() - interval '1 hour', NOW())`,
    [id('cockpit'), workspace, `data:image/jpeg;base64,${cabin.toString('base64')}`, JSON.stringify({ interior: true, asIs: true, shot: 'cockpit-conducteur' })],
  )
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
  await ready(page)
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

test('depuis « Mes rendus » : les photos choisies arrivent dans l’ordre d’un essai', async () => {
  await page.getByRole('button', { name: 'Télécharger plusieurs rendus' }).click()
  const cards = page.locator('main .grid > button')
  // The face first, the three-quarter second: the scenario puts the three-quarter first.
  await cards.nth(0).click()
  await cards.nth(2).click()
  await page.getByRole('link', { name: 'Créer une vidéo' }).click()
  // The full-screen film opens with them; the simple one, this file's subject, takes the same address.
  await expect(page).toHaveURL(/\/app\/create\?photos=/)
  await expect(page.locator('#creer-library li [aria-pressed="true"]')).toHaveCount(2, { timeout: 60_000 })
  await page.goto(page.url().replace('/app/create?', '/app/video?simple=1&'))
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(2, { timeout: 60_000 })
  await expect(photo('3/4 avant droit')).toContainText('1')
  await expect(photo('Face avant')).toContainText('2')
  await expect(viewOfLine(1)).toHaveAttribute('data-value', 'trois-quarts-avant-droit')
  await expect(viewOfLine(2)).toHaveAttribute('data-value', 'avant')
  await expect(createButton()).toContainText('5 crédits')
  // Nothing on the page runs past the phone's edge.
  expect(await overflow()).toBeLessThanOrEqual(0)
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
  await expect(page).toHaveURL(/\/app\/create\?photos=/)
  await expect(page.locator('#creer-library li [aria-pressed="true"]')).toHaveCount(2)
  await page.goto(`/app/video?simple=1&photos=${id('trois-quarts-avant-droit')},${id('avant')}`)
})

test('un seul décor pour l’extérieur : en changer vide la sélection', async () => {
  await expect(photo('Face arrière')).toHaveCount(0)
  await page.getByRole('button', { name: /^Showroom/ }).click()
  await expect(photo('Face arrière')).toBeVisible()
  await expect(photo('Face avant')).toHaveCount(0)
  // The inside has no decor of its own to keep: it stays on offer.
  await expect(inside('Cockpit, côté conducteur')).toBeVisible()
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(0)
  await createButton().click()
  await expect(page.getByRole('alert').filter({ hasText: 'au moins une photo' })).toBeVisible()
  // The server holds the same rule.
  const res = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), id('ailleurs')], format: 'square', renderId: `r${'d'.repeat(32)}` } })
  expect(res.status()).toBe(400)
  expect(await total()).toBe(12)
  // Arriving with both keeps the first one's decor, and says so.
  await page.goto(`/app/video?simple=1&photos=${id('trois-quarts-avant-droit')},${id('ailleurs')},${id('avant')}`)
  await expect(page.getByText('L’extérieur garde un seul décor')).toBeVisible()
  await expect(photo('Face avant')).toContainText('2')
  // A picture added takes its place in the road test, not the last one.
  await photo('Profil gauche').click()
  await expect(viewOfLine(3)).toHaveAttribute('data-value', 'profil-gauche')
})

test('l’intérieur prend sa place, et l’ordre se change à la main', async () => {
  await inside('Cockpit, côté conducteur').click()
  await expect(viewOfLine(4)).toHaveAttribute('data-value', 'cockpit-conducteur')
  await page.getByRole('button', { name: 'Monter l’image 4' }).click()
  await expect(viewOfLine(3)).toHaveAttribute('data-value', 'cockpit-conducteur')
  await page.getByRole('button', { name: 'Remettre dans l’ordre conseillé' }).click()
  await expect(viewOfLine(4)).toHaveAttribute('data-value', 'cockpit-conducteur')
  await expect(page.getByRole('button', { name: 'Remettre dans l’ordre conseillé' })).toHaveCount(0)
  // Its view can be told again, from the views of the inside only.
  await viewOfLine(4).click()
  await expect(page.getByRole('option', { name: 'Cockpit, côté conducteur' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Avant', exact: true })).toHaveCount(0)
  await viewOfLine(4).press('Escape')
  await pickIn(viewOfLine(4), 'Écran et console centrale')
  await expect(viewOfLine(4)).toHaveAttribute('data-value', 'console-centrale')
  await pickIn(viewOfLine(4), 'Cockpit, côté conducteur')
  await page.getByRole('button', { name: 'Retirer l’image 4' }).click()
  await expect(viewOfLine(4)).toHaveCount(0)
  await inside('Cockpit, côté conducteur').click()
  await expect(viewOfLine(4)).toHaveAttribute('data-value', 'cockpit-conducteur')
  expect(await overflow()).toBeLessThanOrEqual(0)
})

test('le texte : une phrase par image, proposée puis modifiée, 35 secondes au plus', async () => {
  await page.getByLabel('Ajouter un texte sur la vidéo').check()
  await expect(createButton()).toContainText('6 crédits')
  await expect(page.getByRole('combobox', { name: 'Modèle', exact: true })).toBeDisabled()
  await pickIn(page.getByRole('combobox', { name: 'Marque', exact: true }), 'Land Rover')
  await pickIn(page.getByRole('combobox', { name: 'Modèle', exact: true }), 'Range Rover')
  await pickIn(page.getByRole('combobox', { name: 'Année', exact: true }), '2019')
  await page.getByLabel('Motorisation').fill('P400e')
  await page.getByLabel('Kilométrage').fill('68 000 km')
  await page.getByLabel('Points forts de cette voiture').fill('Première main')

  await page.route('**/api/presentation-video/text', async route => {
    expect(route.request().postDataJSON()).toEqual({
      vehicle: { make: 'Land Rover', model: 'Range Rover', year: 2019, engine: 'P400e', mileage: '68 000 km', highlights: 'Première main' },
      lines: [
        { photoId: id('trois-quarts-avant-droit'), view: 'trois-quarts-avant-droit' },
        { photoId: id('avant'), view: 'avant' },
        { photoId: id('profil-gauche'), view: 'profil-gauche' },
        { photoId: id('cockpit'), view: 'cockpit-conducteur' },
      ],
      locale: 'fr',
    })
    await route.fulfill({ json: { known: true, lines: ['Voici le Range Rover de 2019, grand SUV à 5 portes.', 'Calandre large et feux fins.', 'Hybride rechargeable de 404 chevaux.', 'Première main, 68 000 kilomètres. Venez le voir.'] } })
  })
  await page.getByRole('button', { name: 'Générer le texte' }).click()
  await expect(sentenceOf(1)).toHaveValue(/grand SUV/)
  await expect(sentenceOf(4)).toHaveValue(/Venez le voir/)
  await expect(page.getByRole('button', { name: 'Proposer un autre texte' })).toBeVisible()
  await expect(page.getByLabel('Lire le texte à voix haute')).toBeChecked()
  await shot('video-390')

  // A sentence too long for two lines on a phone, said where it is.
  await sentenceOf(2).fill('Une calandre très large, des feux très fins et un capot long qui donnent beaucoup d’allure.')
  await expect(page.getByText('Phrase trop longue : 80 caractères au plus.')).toBeVisible()
  await createButton().click()
  await expect(page.getByRole('alert').filter({ hasText: 'trop longue pour l’écran' })).toBeVisible()
  // A long text that still fits once said a little faster: nothing to shorten.
  for (let n = 1; n <= 4; n++) await sentenceOf(n).fill('Une phrase assez longue sur cette voiture et sur tout son équipement de série. '.repeat(2).trim())
  await expect(page.getByText('Durée : environ 35 secondes.').first()).toBeVisible()
  await expect(page.getByText('Ce texte dure plus de 35 secondes. Raccourcissez-le.')).toHaveCount(0)
  // Too long for the video even then: three sentences full of figures over each picture.
  for (let n = 1; n <= 4; n++) await sentenceOf(n).fill('Révisée en 2024, elle a 4 pneus neufs et 2 clés d’origine. '.repeat(3).trim())
  await expect(page.getByText('Ce texte dure plus de 35 secondes. Raccourcissez-le.').first()).toBeVisible()
  await createButton().click()
  // Said under the scenario while it is typed, and again by the button once clicked: on a phone
  // the two are a screen apart.
  await expect(page.getByRole('alert').filter({ hasText: '35 secondes' })).toHaveCount(2)
  expect(await total()).toBe(12)
  await sentenceOf(1).fill('Voici le Range Rover de 2019, grand SUV à 5 portes.')
  await sentenceOf(2).fill('Calandre large et feux fins.')
  await sentenceOf(3).fill('Hybride rechargeable de 404 chevaux.')
  await sentenceOf(4).fill('Première main, 68 000 kilomètres. Venez le voir.')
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
  expect(film.seconds).toBeGreaterThanOrEqual(19.9)
  expect(film.seconds).toBeLessThanOrEqual(35.1)

  // It is heard: music in the file, and a player that is not muted.
  await expect(page.getByLabel('Ajouter une musique à la vidéo')).toBeChecked()
  expect(await video.evaluate((v: HTMLVideoElement) => !v.muted && !v.paused)).toBe(true)
  await expect.poll(() => video.evaluate((v: HTMLVideoElement & { webkitAudioDecodedByteCount: number }) => v.webkitAudioDecodedByteCount)).toBeGreaterThan(0)

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger la vidéo' }).click()
  expect((await download).suggestedFilename()).toBe('virtuauto-video-land-rover-range-rover-2019.mp4')

  type Input = { voice: boolean; seconds: number; vehicle: { model: string; engine: string }; photoIds: string[]; lines: { view: string; kind: string; sentences: string[]; carFound: boolean | null }[] }
  const [row] = await query<{ input: Input }>(`SELECT "generationInput" AS input FROM "Photo" WHERE "workspaceId" = $1 AND "toolsUsed"::text LIKE '%presentation_video%'`, [workspace])
  expect(row.input.vehicle).toMatchObject({ model: 'Range Rover', engine: 'P400e' })
  expect(row.input.voice).toBe(true)
  expect(row.input.seconds).toBeGreaterThanOrEqual(19.9)
  expect(row.input.photoIds).toEqual([id('trois-quarts-avant-droit'), id('avant'), id('profil-gauche'), id('cockpit')])
  // Each picture with its own sentences, the car found on the outside ones.
  expect(row.input.lines.map(l => [l.view, l.kind, l.sentences.length, l.carFound])).toEqual([
    ['trois-quarts-avant-droit', 'exterior', 1, true], ['avant', 'exterior', 1, true], ['profil-gauche', 'exterior', 1, true], ['cockpit-conducteur', 'interior', 2, null],
  ])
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
  await page.goto('/app/video?simple=1')
  // The scenario comes back as it was left: pictures, sentences and vehicle.
  await expect(sentenceOf(4)).toHaveValue(/Venez le voir/)
  await expect(viewOfLine(4)).toHaveAttribute('data-value', 'cockpit-conducteur')
  await expect(page.getByRole('combobox', { name: 'Modèle', exact: true })).toContainText('Range Rover')
  await expect(page.getByLabel('Motorisation')).toHaveValue('P400e')
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(4)
  await createButton().click()
  await expect(page.getByText('Il vous faut 6 crédits pour cette action, il vous en reste 1.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Obtenir des crédits/ })).toHaveAttribute('href', /billing/)
  // The server says no as well.
  const res = await page.request.post('/api/presentation-video', { data: { photoIds: [id('avant'), id('profil-gauche')], format: 'square', renderId: `r${'e'.repeat(32)}` } })
  expect(res.status()).toBe(402)
  expect(await total()).toBe(1)
})

test('un brouillon de l’ancienne page s’ouvre encore : son texte est réparti sur ses photos', async () => {
  // As the first form kept it: the pictures, and one text for the whole video.
  const draft = {
    userId: id('user'), selected: [id('avant'), id('trois-quarts-avant-droit')], format: 'square', withText: true,
    car: { make: 'Land Rover', model: 'Range Rover', year: '2019' }, text: 'Le Range Rover de 2019.\nBoîte automatique à 8 rapports.', music: true, voice: true,
  }
  await page.evaluate(d => sessionStorage.setItem('virtuauto-video-draft', JSON.stringify(d)), draft)
  await page.goto('/app/video?simple=1')
  await expect(page.locator('main li [aria-pressed="true"]')).toHaveCount(2)
  await expect(sentenceOf(1)).toHaveValue('Le Range Rover de 2019.')
  await expect(sentenceOf(2)).toHaveValue('Boîte automatique à 8 rapports.')
  await expect(page.getByRole('radio', { name: /Carré/ })).toBeChecked()
  expect(errors).toEqual([])
})

test('sur un grand écran : deux colonnes, rien ne déborde', async () => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/app/video?simple=1')
  await expect(viewOfLine(1)).toBeVisible()
  expect(await overflow()).toBeLessThanOrEqual(0)
  // The scenario beside the text and the format, not under them.
  const scenario = await page.getByRole('heading', { name: '3. Le scénario' }).boundingBox()
  const format = await page.getByRole('heading', { name: '4. Le format, la caméra et le son' }).boundingBox()
  expect(format!.x).toBeGreaterThan(scenario!.x + 200)
  await shot('video-1440')
  await page.setViewportSize({ width: 390, height: 844 })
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
