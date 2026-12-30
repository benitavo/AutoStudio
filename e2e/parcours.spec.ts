import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { creditsOf, deleteAccount, query, refuseCookies, resetSignupLimit, tokenFor, ready } from './helpers'

// A dealer's whole journey, in order, on a fresh account: sign-up from the pricing page, the
// workspace, a real render (E2E_RENDER=1 only: it calls Gemini), the email link, a photo without
// a car refused, the library, billing without Stripe, the brand kit, sign-out, a forgotten
// password. The account is deleted at the end.
test.describe.configure({ mode: 'serial' })

const RENDER = process.env.E2E_RENDER === '1'
const email = `parcours-${Date.now()}@virtuauto.local`
const password = 'Parcours-2026'
const newPassword = 'Nouveau-mdp-2026'
const fixture = (name: string) => path.join(__dirname, 'fixtures', name)

let page: Page

test.beforeAll(async ({ browser }) => {
  await resetSignupLimit()
  page = await browser.newPage()
})

test.afterAll(async () => {
  await page.close()
  await deleteAccount(email)
})

test('inscription depuis les tarifs : l’offre choisie est rappelée, puis l’attente de l’email', async () => {
  await page.goto('/pricing')
  await refuseCookies(page)
  await page.goto('/signup?plan=pro')
  // Visible copies only: while React streams the page, its content also sits for a moment in a
  // hidden block (div[hidden]) before being moved into place.
  await expect(page.getByText(/Vous avez choisi l.offre/).filter({ visible: true })).toContainText('Pro')

  // A weak password is explained instead of silently refused.
  await page.getByLabel('Nom complet').fill('Camille Test')
  await page.getByLabel(/Nom du garage/).fill('Garage du Parcours')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Téléphone').fill('06 12 34 56 78')
  await page.getByLabel(/Mot de passe/).fill('court')
  await page.getByRole('button', { name: /Créer mon compte/ }).click()
  await expect(page).toHaveURL(/\/signup/)

  await page.getByLabel(/Mot de passe/).fill(password)
  await page.getByRole('button', { name: /Créer mon compte/ }).click()
  await expect(page).toHaveURL(/\/check-email/, { timeout: 30_000 })
})

test('espace : il s’ouvre sur « Créer », les crédits offerts sont affichés', async () => {
  const { monthly, bonus } = await creditsOf(email)
  expect(monthly + bonus).toBeGreaterThan(0)
  await page.goto('/app')
  await expect(page).toHaveURL(/\/app\/create$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Créer' })).toBeVisible()
  await page.getByRole('link', { name: 'Mon compte' }).press('Enter')
  await expect(page.getByRole('region', { name: 'Mon compte' })).toContainText(`Crédits restants${monthly + bonus}`)
})

test('éditeur : un vrai rendu, un crédit débité, le rendu se télécharge', async () => {
  test.skip(!RENDER, 'vrai rendu Gemini : lancer avec E2E_RENDER=1')
  test.setTimeout(240_000)
  const before = await creditsOf(email)
  await page.goto('/app/editor')
  await page.locator('input[type="file"][multiple]').setInputFiles(fixture('voiture.jpg'))
  await page.getByRole('button', { name: /Générer mon rendu/ }).click()
  await expect(page.getByText('Rendu généré').filter({ visible: true })).toBeVisible({ timeout: 200_000 })
  const after = await creditsOf(email)
  expect(after.monthly + after.bonus).toBe(before.monthly + before.bonus - 1)

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger' }).first().click()
  expect((await download).suggestedFilename()).toMatch(/^virtuauto-.*\.png$/)
})

test('email confirmé par le lien reçu', async () => {
  const token = await tokenFor('verify', email)
  await page.goto(`/api/auth/verify-email?token=${token}&email=${encodeURIComponent(email)}`)
  await expect(page).toHaveURL(/\/app/)
  const [user] = await query<{ verified: Date | null }>('SELECT "emailVerified" AS verified FROM "User" WHERE email = $1', [email])
  expect(user.verified).not.toBeNull()

  // Opened a second time (double click, mail scanner): no « lien expiré » for a confirmed address.
  await page.goto(`/api/auth/verify-email?token=${token}&email=${encodeURIComponent(email)}`)
  await expect(page).toHaveURL(/\/app\/create$/)
})

test('éditeur : une photo sans voiture est refusée sans débit', async () => {
  test.skip(!RENDER, 'lecture de la photo par Gemini : lancer avec E2E_RENDER=1')
  test.setTimeout(120_000)
  const before = await creditsOf(email)
  await page.goto('/app/editor')
  await page.locator('input[type="file"][multiple]').setInputFiles(fixture('sans-voiture.jpg'))
  await page.getByRole('button', { name: /Générer mon rendu/ }).click()
  await expect(page.getByRole('alert').filter({ hasText: /Aucun véhicule/ })).toBeVisible({ timeout: 90_000 })
  expect(await creditsOf(email)).toEqual(before)
})

test('bibliothèque : le rendu s’y trouve et se télécharge, ou l’invitation à commencer', async () => {
  await page.goto('/app/library')
  if (!RENDER) {
    await expect(page.getByRole('heading', { name: 'Aucun rendu encore' })).toBeVisible()
    return
  }
  await page.locator('main button img').first().click()
  const link = page.getByRole('link', { name: 'Télécharger' })
  await expect(link).toHaveAttribute('download', /^virtuauto-.*\.png$/)
  // The renders live on another site, where a browser ignores `download`: the click must save the
  // file, not open the picture.
  const saved = page.waitForEvent('download')
  await link.click()
  expect((await saved).suggestedFilename()).toMatch(/^virtuauto-.*\.png$/)
})

test('éditeur : les textes d’aide en gris atteignent le contraste AA sur leur fond', async () => {
  await page.goto('/app/editor')
  await expect(page.getByText(/Déposez vos photos/)).toBeVisible()
  // Every grey help text, against the first opaque background behind it: at least 4.5:1.
  const worst = await page.evaluate(() => {
    const rgba = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number)
    const lum = ([r, g, b]: number[]) => [r, g, b].map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0)
    const bgOf = (el: Element | null): number[] => {
      for (; el; el = el.parentElement) {
        const c = rgba(getComputedStyle(el).backgroundColor)
        if (c.length >= 3 && (c[3] ?? 1) >= 0.99) return c
      }
      return [255, 255, 255]
    }
    let min = 21, where = ''
    for (const el of document.querySelectorAll('main [class*="text-as-muted"], main [class*="text-charcoal"]')) {
      if (!el.textContent?.trim() || !(el as HTMLElement).offsetParent) continue
      const fg = rgba(getComputedStyle(el).color), bg = bgOf(el), a = fg[3] ?? 1
      const mixed = [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a))
      const [l1, l2] = [lum(mixed), lum(bg)].sort((x, y) => y - x)
      const ratio = (l1 + 0.05) / (l2 + 0.05)
      if (ratio < min) { min = ratio; where = el.textContent.trim().slice(0, 60) }
    }
    return { min, where }
  })
  expect(worst.min, `« ${worst.where} »`).toBeGreaterThanOrEqual(4.5)
})

test('visionneuse : sur son fond sombre, textes clairs et focus clavier visible', async () => {
  // A finished render placed in this account's library (local database), so the viewer opens
  // without a Gemini call.
  const [ws] = await query<{ id: string }>(
    `SELECT m."workspaceId" AS id FROM "WorkspaceMember" m JOIN "User" u ON u.id = m."userId" WHERE u.email = $1`,
    [email],
  )
  await query(
    `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "updatedAt")
     VALUES ($1, $2, '/compare/suv/before-md.webp', '/compare/suv/studio-blanc-md.webp', '/compare/suv/thumb-studio-blanc.webp', 'ENHANCED', 'studio-blanc', NOW())`,
    [`e2e-visionneuse-${Date.now()}`, ws.id],
  )
  await page.goto('/app/library')
  await page.locator('main button img').first().click()
  const close = page.getByRole('button', { name: 'Fermer' })
  await expect(close).toBeVisible()

  // Reached with the keyboard, as a keyboard user would.
  for (let i = 0; i < 60 && !(await close.evaluate(el => el === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  const luminance = (css: string) => {
    const [r, g, b] = (css.match(/[\d.]+/g) ?? []).map(Number).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  // The near-black overlay: the focus ring, the icons and the captions must be light on it.
  expect(luminance(await close.evaluate(el => getComputedStyle(el).outlineColor))).toBeGreaterThan(0.5)
  expect(luminance(await close.evaluate(el => getComputedStyle(el).color))).toBeGreaterThan(0.5)
  const caption = page.getByText('Studio blanc', { exact: true }).last()
  expect(luminance(await caption.evaluate(el => getComputedStyle(el).color))).toBeGreaterThan(0.5)
  await page.keyboard.press('Escape')
})

test('facturation sans Stripe : le choix d’un plan ou d’un pack donne un message clair', async () => {
  await page.goto('/app/billing')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Découverte')

  await page.getByRole('button', { name: 'Choisir un plan' }).click()
  await expect(page.getByRole('heading', { name: 'Changer de plan' })).toBeFocused()

  await page.getByRole('button', { name: /Passer à Essentiel/ }).click()
  await expect(page.getByRole('alert').filter({ hasText: /paiement est temporairement indisponible/ })).toBeVisible()

  await page.getByRole('button', { name: 'Recharger' }).click()
  await page.getByRole('button', { name: /^Payer / }).click()
  await expect(page.getByText(/paiement est temporairement indisponible/).last()).toBeVisible()
})

test('kit de marque : le nom et le logo sont enregistrés', async () => {
  await page.goto('/app/brand-kit')
  const name = page.getByLabel("Nom de l'entreprise")
  await name.fill('Garage du Parcours')
  await page.locator('input[type="file"]').setInputFiles(path.join(__dirname, '..', 'scripts', 'marketing', 'demo', 'logo-votre-garage.png'))
  await expect(page.getByRole('button', { name: 'Changer le logo' }).first()).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('button', { name: /Enregistré/ })).toBeVisible({ timeout: 30_000 })
  await page.reload()
  await expect(page.getByLabel("Nom de l'entreprise")).toHaveValue('Garage du Parcours')
  await expect(page.getByRole('button', { name: 'Changer le logo' }).first()).toBeVisible()
})

test('déconnexion : l’espace renvoie vers la connexion, qui ramène à la page demandée', async () => {
  await ready(page)
  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page).toHaveURL(/\/signin/)
  await ready(page)
  await page.goto('/app/library')
  await expect(page).toHaveURL(/\/signin\?callbackUrl=/)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/\/app\/library/)
})

test('mot de passe oublié : lien reçu, nouveau mot de passe, connexion', async () => {
  await ready(page)
  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page).toHaveURL(/\/signin/)
  await ready(page)
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: /Envoyer le lien/ }).click()
  await expect.poll(() => tokenFor('reset', email).catch(() => ''), { timeout: 15_000 }).not.toBe('')

  const token = await tokenFor('reset', email)
  await page.goto(`/reset-password?token=${token}&email=${encodeURIComponent(email)}`)
  await page.locator('#password').fill(newPassword)
  await page.locator('#password2').fill(newPassword)
  await page.getByRole('button', { name: /Enregistrer le mot de passe/ }).click()
  // The new password opens the account at once.
  await expect(page).toHaveURL(/\/app/, { timeout: 15_000 })

  // The old one is refused, the new one works again.
  await ready(page)
  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page).toHaveURL(/\/signin/)
  await ready(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page.getByRole('alert')).toBeVisible()

  await page.getByLabel('Mot de passe', { exact: true }).fill(newPassword)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL(/\/app/)
})
