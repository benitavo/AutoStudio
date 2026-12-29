import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { interiorFileName } from '../src/lib/car-view'
import { GUIDED_SHOTS, INTERIOR_SHOTS } from '../src/lib/guided-shots'
import { readFileSync } from 'node:fs'
import { collectErrors, creditsOf, deleteAccount, query, refuseCookies, resetSignupLimit } from './helpers'

// The guided shoot on a phone, with Chrome's fake camera and simulated tilt: the seven angles,
// the height advice, a photo taken again, an angle skipped, the photos in the editor, and the way
// round when the camera is refused. Local database, no render: no credit is spent.
test.describe.configure({ mode: 'serial' })

const email = `guidee-${Date.now()}@virtuauto.local`
const photo = path.join(__dirname, 'fixtures', 'voiture.jpg')
const SHOTS = process.env.E2E_SCREENSHOTS // folder for screenshots, none by default

let page: Page
let errors: string[] = []

/** Holds the phone upright, its camera looking down by `down` degrees; eased by the page, so repeated. */
async function tilt(p: Page, down: number, sideways = false) {
  await p.evaluate(async ([d, side]) => {
    for (let i = 0; i < 40; i++) {
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', side ? { alpha: 0, beta: 0, gamma: -(90 - (d as number)) } : { alpha: 0, beta: 90 - (d as number), gamma: 0 }))
      await new Promise(r => setTimeout(r, 15))
    }
  }, [down, sideways] as const)
}
/** Opens the shoot with the outside only, or with both parts. */
async function open(p: Page, inside = false) {
  await p.getByRole('button', { name: 'Commencer', exact: true }).click()
  if (!inside) await p.getByRole('checkbox', { name: 'Intérieur' }).click()
}
const shoot = (p: Page) => p.getByRole('button', { name: 'Prendre la photo' }).click()
const snap = async (p: Page, name: string) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`), caret: 'initial' }) }

test.beforeAll(async ({ browser }) => {
  await resetSignupLimit()
  page = await browser.newPage({ permissions: ['camera'] })
  // The dev server's own badge covers the bottom left button of a phone.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: 'nextjs-portal { display: none }' }))
  }))
  await page.goto('/signup')
  await refuseCookies(page)
  await page.getByLabel('Nom complet').fill('Prise Guidée')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Téléphone').fill('06 12 34 56 78')
  await page.getByLabel(/Mot de passe/).fill('Prise-guidee-2026')
  await page.getByRole('button', { name: /Créer mon compte/ }).click()
  await expect(page).not.toHaveURL(/\/signup$/, { timeout: 30_000 })
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

test('hauteur : trop haut, trop bas, puis bonne hauteur', async () => {
  errors = collectErrors(page)
  await page.goto('/app/editor')
  await refuseCookies(page)
  await snap(page, '01-editeur')
  await open(page)
  await snap(page, '02-introduction')
  await page.getByRole('button', { name: 'Ouvrir l’appareil photo' }).click()
  await expect(page.getByRole('button', { name: 'Prendre la photo' })).toBeEnabled()
  await snap(page, '03-sans-capteur')
  const advice = page.locator('[data-advice]')
  for (const [down, expected] of [[18, 'too-high'], [-8, 'too-low'], [6, 'good']] as const) {
    await tilt(page, down)
    await expect(advice).toHaveAttribute('data-advice', expected)
    await snap(page, `04-${expected}`)
  }
  // On its side with the page still upright: rotation is locked.
  await tilt(page, 6, true)
  await expect(advice).toHaveAttribute('data-advice', 'rotation-locked')
})

test('photo prise trop haut : signalée, puis reprise', async () => {
  await tilt(page, 18)
  await shoot(page)
  await expect(page.getByText('Photo prise de trop haut : mieux vaut la reprendre.')).toBeVisible()
  await snap(page, '05-verification')
  await page.getByRole('button', { name: 'Reprendre' }).click()
  await expect(page.getByText('Photo 1 sur 7')).toBeVisible()
})

test('les sept angles, un passé puis repris, arrivent dans l’éditeur sans débit', async () => {
  const before = await creditsOf(email)
  for (let n = 1; n <= 7; n++) {
    await expect(page.getByText(`Photo ${n} sur 7`)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Prendre la photo' })).toBeEnabled()
    if (n === 3) { await page.getByRole('button', { name: 'Passer cet angle' }).click(); continue }
    await tilt(page, 6)
    await snap(page, `06-angle-${n}`)
    await shoot(page)
    await page.getByRole('button', { name: 'Garder' }).click()
  }
  await expect(page.getByRole('heading', { name: '6 photos sur 7' })).toBeVisible()
  await snap(page, '07-recapitulatif')
  await page.getByRole('button', { name: /Profil gauche/ }).click()
  await shoot(page)
  await page.getByRole('button', { name: 'Garder' }).click()
  await expect(page.getByRole('heading', { name: '7 photos sur 7' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuer et choisir le fond' }).click()

  await expect(page.getByRole('img', { name: 'Photo 7', exact: true })).toBeVisible()
  // 4:3, and wider than high although the phone is upright.
  const size = await page.getByRole('img', { name: 'Photo 1', exact: true }).evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight)
  expect(size).toBeCloseTo(4 / 3, 1)
  await expect(page.getByRole('heading', { name: 'Fond sélectionné' })).toBeInViewport()
  await expect(page.getByRole('button', { name: /Générer mes 7 rendus/ })).toBeVisible()
  await page.waitForTimeout(800)
  await snap(page, '08-choix-du-fond')
  expect(await creditsOf(email)).toEqual(before)
})

test('un fond pour chaque angle : montré pour chaque décor, demandé pour chaque photo', async () => {
  const angles = page.locator('[data-angles] img')
  await expect(angles).toHaveCount(8)
  for (const [name, slug] of [['Studio noir', 'studio-noir'], ['Showroom du soir', 'showroom-nuit']]) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(angles.first()).toHaveAttribute('src', new RegExp(slug))
    await angles.last().scrollIntoViewIfNeeded()
    for (const img of await angles.all()) {
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0)
    }
    await snap(page, `12-angles-${slug}`)
  }
  // The render itself is answered here: nothing reaches the server, no credit is spent.
  const asked: string[] = []
  await page.route('**/api/me', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), monthlyCredits: 50 } })
  })
  await page.route('**/api/background-swap', async route => {
    const { images, backgroundSlug } = route.request().postDataJSON()
    asked.push(`${backgroundSlug}/${images[0].view}`)
    await route.fulfill({ json: { results: [{ index: 0, photoId: `faux-${asked.length}`, enhancedUrl: '/compare/citadine/showroom-nuit.webp' }] } })
  })
  await page.getByRole('button', { name: /Générer mes 7 rendus/ }).click()
  await expect.poll(() => asked.length).toBe(7)
  expect(asked.sort()).toEqual(GUIDED_SHOTS.map(s => `showroom-nuit/${s.id}`).sort())
  await page.unrouteAll({ behavior: 'wait' })
})

test('logo sur le mur : seulement si le client le demande, avec un aperçu', async () => {
  const logo = `data:image/png;base64,${readFileSync(path.join(__dirname, '../scripts/marketing/demo/logo-votre-garage.png')).toString('base64')}`
  await query(
    `UPDATE "Workspace" SET "logoUrl" = $1 WHERE id IN (
       SELECT m."workspaceId" FROM "WorkspaceMember" m JOIN "User" u ON u.id = m."userId" WHERE u.email = $2)`,
    [logo, email],
  )
  await page.goto('/app/editor')
  await page.locator('input[type="file"]').first().setInputFiles(photo)
  const asked: unknown[] = []
  await page.route('**/api/background-swap', async route => {
    asked.push(route.request().postDataJSON().logo ?? null)
    await route.fulfill({ json: { results: [{ index: 0, error: 'essai', code: 'invalid' }] } })
  })
  const generate = page.getByRole('button', { name: /^Générer (mon|mes|le)/ })
  await expect(page.getByRole('switch', { name: 'Ajouter mon logo sur les rendus' })).toHaveAttribute('aria-checked', 'false')
  await generate.click()
  await expect.poll(() => asked).toEqual([null])

  await page.getByRole('button', { name: 'Sur le mur' }).click()
  const preview = page.getByRole('img', { name: 'Votre logo sur le mur du décor' })
  await preview.scrollIntoViewIfNeeded()
  await expect.poll(() => preview.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(800)
  await page.waitForTimeout(800)
  await snap(page, '13-logo-mur')
  await expect(generate).toBeEnabled()
  await generate.click()
  await expect.poll(() => asked).toEqual([null, { corner: 'wall' }])

  await page.getByRole('button', { name: 'Dans un coin' }).click()
  await expect(preview).toHaveCount(0)
  await snap(page, '14-logo-coin')
  await expect(generate).toBeEnabled()
  await generate.click()
  await expect.poll(() => asked).toEqual([null, { corner: 'wall' }, { corner: 'bottom-right' }])
  await page.unrouteAll({ behavior: 'wait' })
})

test('connexion coupée pendant le rendu : le rendu est retrouvé, pas redemandé', async () => {
  await page.goto('/app/editor')
  await page.locator('input[type="file"]').first().setInputFiles(photo)
  const sent: string[] = []
  let asked = 0
  await page.route('**/api/background-swap', async route => {
    sent.push(route.request().postDataJSON().images[0].renderId)
    await route.abort('connectionreset')
  })
  await page.route('**/api/photos/*/status', async route => {
    expect(route.request().url()).toContain(sent[0])
    asked++
    await route.fulfill({ json: asked < 2 ? { state: 'processing' } : { state: 'done', result: { index: 0, photoId: sent[0], enhancedUrl: '/compare/citadine/showroom-nuit.webp' } } })
  })
  await page.getByRole('button', { name: /^Générer (mon|mes|le)/ }).click()
  await expect(page.locator('img[src*="showroom-nuit.webp"]').first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/connexion au serveur|connexion a été coupée/i)).toHaveCount(0)
  expect(sent).toHaveLength(1)
  await page.unrouteAll({ behavior: 'wait' })
  // The browser logs the cut itself; nothing else may have gone wrong.
  expect(errors.splice(0).filter(e => !/ERR_CONNECTION_RESET/.test(e))).toEqual([])
})

test('téléphone à l’horizontale : tout tient à l’écran ; fermer garde les photos prises', async () => {
  await page.goto('/app/editor')
  await page.setViewportSize({ width: 844, height: 390 })
  await open(page)
  await page.getByRole('button', { name: 'Ouvrir l’appareil photo' }).click()
  await expect(page.getByRole('button', { name: 'Prendre la photo' })).toBeEnabled()
  await tilt(page, 6, true)
  await expect(page.locator('[data-advice]')).toHaveAttribute('data-advice', 'good')
  await expect(page.getByRole('button', { name: 'Prendre la photo' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Passer cet angle' })).toBeInViewport({ ratio: 1 })
  await snap(page, '09-horizontal')
  await shoot(page)
  // The photo itself, not a black frame.
  const review = page.getByRole('img', { name: 'Face avant' })
  await expect.poll(() => review.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  const light = await review.evaluate((i: HTMLImageElement) => {
    const c = document.createElement('canvas'); c.width = c.height = 16
    const g = c.getContext('2d')!; g.drawImage(i, 0, 0, 16, 16)
    return Math.max(...g.getImageData(0, 0, 16, 16).data.filter((_, k) => k % 4 !== 3))
  })
  expect(light).toBeGreaterThan(40)
  await snap(page, '10-horizontal-verification')
  await page.getByRole('button', { name: 'Garder' }).click()
  await page.getByRole('button', { name: 'Fermer' }).click()
  await expect(page.getByRole('img', { name: 'Photo 1', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
})

test('intérieur : le décor derrière les vitres de cinq vues, les autres gardées et jointes au téléchargement', async () => {
  test.setTimeout(120_000)
  await page.goto('/app/editor')
  const before = await creditsOf(email)
  await open(page, true)
  await snap(page, '20-choix-des-parties')
  await page.getByRole('checkbox', { name: 'Extérieur' }).click()
  await page.getByRole('checkbox', { name: 'Intérieur' }).click()
  await expect(page.getByRole('button', { name: 'Ouvrir l’appareil photo' })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Intérieur' }).click()
  await page.getByRole('button', { name: 'Ouvrir l’appareil photo' }).click()
  for (const [i, s] of INTERIOR_SHOTS.entries()) {
    await expect(page.getByText(`Photo ${i + 1} sur 7`)).toBeVisible()
    await expect(page.getByRole('heading', { name: s.label })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Prendre la photo' })).toBeEnabled()
    if (i === 0) {
      await tilt(page, 35)
      await expect(page.locator('[data-advice]')).toContainText('Trop plongeant')
    }
    await tilt(page, 15)
    await expect(page.locator('[data-advice]')).toHaveAttribute('data-advice', 'good')
    await snap(page, `21-interieur-${i + 1}`)
    await shoot(page)
    await page.getByRole('button', { name: 'Garder' }).click()
  }
  await expect(page.getByRole('heading', { name: '7 photos sur 7' })).toBeVisible()

  // The outside is added from the summary: one photo of it, the others left out.
  await page.getByRole('button', { name: 'Ajouter l’extérieur (7 photos)' }).click()
  await expect(page.getByRole('heading', { name: 'Face avant' })).toBeVisible()
  await shoot(page)
  await page.getByRole('button', { name: 'Garder' }).click()
  await page.keyboard.press('Escape')

  await expect(page.getByRole('img', { name: 'Photo 8', exact: true })).toBeVisible()
  // Five of the seven show the outside; they all stay as they are until the dealer asks.
  const choice = page.getByRole('checkbox', { name: /Mettre le décor derrière les vitres/ })
  await expect(choice).not.toBeChecked()
  await expect(page.getByRole('button', { name: /Générer mon rendu/ })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Télécharger l’intérieur (7)' })).toBeVisible()
  await choice.check()
  await expect(page.getByRole('button', { name: /Générer mes 6 rendus/ })).toBeEnabled()
  await page.locator('[data-interior]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  await snap(page, '22-editeur')

  // Each with the side its decor is seen from (answered here: nothing reaches the server).
  const asked: string[] = []
  await page.route('**/api/background-swap', async route => {
    const body = route.request().postDataJSON()
    expect(body.decorInside).toBe(true)
    asked.push(body.images[0].view ?? `dedans ${body.images[0].outside}`)
    await route.fulfill({ json: { results: [{ index: 0, photoId: `faux-interieur-${asked.length}`, enhancedUrl: '/compare/citadine/showroom-nuit.webp' }] } })
  })
  // Six renders cost more than a new account holds.
  await page.route('**/api/me', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...await response.json(), monthlyCredits: 20 } })
  })
  await page.getByRole('button', { name: /Générer mes 6 rendus/ }).click()
  const all = page.getByRole('button', { name: 'Tout télécharger (8)' }).first()
  await expect(all).toBeVisible()
  expect(asked.sort()).toEqual(['avant', 'dedans arriere', 'dedans arriere', 'dedans profil-droit', 'dedans profil-gauche', 'dedans profil-gauche'])
  const download = page.waitForEvent('download')
  await all.click()
  const zip = readFileSync(await (await download).path()).toString('latin1')
  for (const [i, s] of INTERIOR_SHOTS.entries()) if (!s.outside) expect(zip).toContain(`virtuauto-${interiorFileName(i, 'jpg')}`)
  expect(await creditsOf(email)).toEqual(before)

  // The two left as they are (dials, console) go to « Mes rendus » for the video only on a click,
  // as they are and without a credit, each saying what it shows.
  await page.getByRole('button', { name: 'Garder pour la vidéo' }).click()
  await expect(page.getByText('2 photos d’intérieur gardées pour la vidéo, telles quelles, dans Mes rendus : effacées au bout de 30 jours.')).toBeVisible()
  const kept = await query<{ shot: string; tools: string; status: string }>(
    `SELECT p."generationInput"->>'shot' AS shot, p."toolsUsed"::text AS tools, p.status
       FROM "Photo" p JOIN "WorkspaceMember" m ON m."workspaceId" = p."workspaceId" JOIN "User" u ON u.id = m."userId"
      WHERE u.email = $1 AND p."toolsUsed"::text LIKE '%interior_photo%' ORDER BY 1`, [email])
  expect(kept).toEqual(['compteur', 'console-centrale'].map(shot => ({ shot, tools: '["interior_photo"]', status: 'ENHANCED' })))
  expect(await creditsOf(email)).toEqual(before)
  await expect(page.getByRole('link', { name: 'Créer la vidéo' })).toBeVisible()
  await page.unrouteAll({ behavior: 'wait' })
  // The made-up render has no record to mark as downloaded; nothing else may have gone wrong.
  expect(errors.splice(0).filter(e => !/404|403/.test(e))).toEqual([])
})

test('photo d’intérieur importée : gardée, puis relancée seule avec le décor derrière les vitres', async () => {
  await page.goto('/app/editor')
  const choice = page.getByRole('checkbox', { name: /Mettre le décor derrière les vitres/ })
  await page.evaluate(() => localStorage.removeItem('virtuauto-decor-inside'))
  await page.reload()
  const asked: boolean[] = []
  await page.route('**/api/background-swap', async route => {
    const { decorInside } = route.request().postDataJSON()
    asked.push(decorInside)
    await route.fulfill({ json: { results: [decorInside
      ? { index: 0, photoId: 'faux-importee', enhancedUrl: '/compare/citadine/showroom-nuit.webp' }
      : { index: 0, error: 'Photo d’intérieur', code: 'unsuitable_photo', reason: 'interior', status: 422 }] } })
  })
  await page.locator('input[type=file][multiple]').setInputFiles('e2e/fixtures/voiture.jpg')
  await expect(choice).not.toBeChecked()
  await page.getByRole('button', { name: /Générer mon rendu/ }).click()
  await expect(page.getByRole('button', { name: 'Télécharger l’intérieur (1)' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Relancer/ })).toHaveCount(0)
  await choice.check()
  await page.getByRole('button', { name: /Relancer · 1 crédit/ }).click()
  await expect(page.getByText('Rendu généré')).toBeVisible()
  expect(asked).toEqual([false, true])
  await page.unrouteAll({ behavior: 'wait' })
  await page.evaluate(() => localStorage.removeItem('virtuauto-decor-inside'))
  errors.splice(0)
})

test('appareil photo refusé : la photo passe par l’application du téléphone', async () => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('refusé', 'NotAllowedError'))
  })
  await page.goto('/app/editor')
  await open(page)
  await page.getByRole('button', { name: 'Ouvrir l’appareil photo' }).click()
  await expect(page.getByText(/n’est pas accessible/)).toBeVisible()
  await snap(page, '11-camera-refusee')
  await page.locator('input[type="file"][capture]').setInputFiles(photo)
  await page.getByRole('button', { name: 'Garder' }).click()
  await expect(page.getByText('Photo 2 sur 7')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('img', { name: 'Photo 1', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
