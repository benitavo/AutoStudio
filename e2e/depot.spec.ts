import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { deleteAccount, refuseCookies, resetSignupLimit } from './helpers'

// The photo dropped on the home page waits through sign-up or sign-in (IndexedDB) and opens in
// the journey (/app/create); a file that is not a usable photo is refused under the zone, without leaving the
// page. Local database, no render. The account is deleted at the end.
test.describe.configure({ mode: 'serial' })

const email = `depot-${Date.now()}@virtuauto.local`
const password = 'Depot-photo-2026'
const photo = path.join(__dirname, 'fixtures', 'voiture.jpg')

let page: Page

test.beforeAll(async ({ browser }) => {
  await resetSignupLimit()
  page = await browser.newPage()
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

async function dropOnHero(p: Page, files: Parameters<Page['setInputFiles']>[1]) {
  await p.goto('/')
  await refuseCookies(p)
  await p.locator('input[type="file"]').first().setInputFiles(files)
}

test('photo déposée → inscription → la photo est dans « Créer »', async () => {
  await dropOnHero(page, photo)
  await expect(page).toHaveURL(/\/signup/)
  await page.getByLabel('Nom complet').fill('Dépôt Test')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Téléphone').fill('06 12 34 56 78')
  await page.getByLabel(/Mot de passe/).fill(password)
  await page.getByRole('button', { name: /Créer mon compte/ }).click()
  await expect(page).toHaveURL(/\/app\/create/, { timeout: 30_000 })
  await page.getByRole('navigation', { name: 'Étapes' }).getByRole('button', { name: 'Photos' }).click()
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Photo 2' })).toHaveCount(0)
})

test('photo déposée → connexion à un compte existant → la photo est dans « Créer »', async () => {
  await page.context().clearCookies()
  await dropOnHero(page, photo)
  await expect(page).toHaveURL(/\/signup/)
  await page.getByRole('link', { name: 'Se connecter' }).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(/\/signin/)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/\/app\/create/, { timeout: 30_000 })
  await page.getByRole('navigation', { name: 'Étapes' }).getByRole('button', { name: 'Photos' }).click()
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible()
  // Read once: a later visit to the workspace does not bring the photo back.
  await page.goto('/app')
  await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page).toHaveURL(/\/app$/)
})

test('fichier refusé : ni un PDF ni une photo de plus de 20 Mo ne quittent l’accueil', async () => {
  await page.context().clearCookies()
  await dropOnHero(page, { name: 'devis.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') })
  await expect(page.getByRole('alert').filter({ hasText: /n.est pas une image/ })).toBeVisible()
  await expect(page).toHaveURL(/localhost:\d+\/$/)

  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'grosse.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(21 * 1024 * 1024),
  })
  await expect(page.getByRole('alert').filter({ hasText: /limite est de 20 Mo/ })).toBeVisible()
  await expect(page).toHaveURL(/localhost:\d+\/$/)
})
