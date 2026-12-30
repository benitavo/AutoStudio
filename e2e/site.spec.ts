import { expect, test } from '@playwright/test'
import { collectErrors, refuseCookies } from './helpers'

// The public site, on a desktop and on a phone (projects « ordinateur » and « mobile »).

/** Every page the sitemap lists, plus the pages it leaves out on purpose. */
async function publicPaths(baseURL: string, request: import('@playwright/test').APIRequestContext): Promise<string[]> {
  const xml = await (await request.get('/sitemap.xml')).text()
  const fromSitemap = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname)
  const extra = ['/signin', '/signup', '/forgot-password', '/unsubscribe', '/book-a-demo']
  return [...new Set([...fromSitemap, ...extra])].filter(p => !p.startsWith('/api')).sort()
}

test('chaque page publique répond, a un titre et un h1, sans erreur ni débordement, et son image d’aperçu existe', async ({ page, request, baseURL }) => {
  test.setTimeout(600_000)
  const paths = await publicPaths(baseURL!, request)
  expect(paths.length).toBeGreaterThan(30)
  const problems: string[] = []
  // Preview images for link cards (og:image, twitter:image), checked once each after the loop.
  const previews = new Map<string, string>()
  for (const path of paths) {
    const errors = collectErrors(page)
    const res = await page.goto(path, { waitUntil: 'load' })
    if (!res || res.status() !== 200) { problems.push(`${path} : HTTP ${res?.status()}`); continue }
    // Drawn in the browser on /unsubscribe, which reads its link's parameters.
    await page.locator('h1').first().waitFor({ timeout: 5_000 }).catch(() => {})
    const title = await page.title()
    if (!title.trim()) problems.push(`${path} : pas de <title>`)
    if ((await page.locator('h1').count()) !== 1) problems.push(`${path} : ${await page.locator('h1').count()} h1`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) problems.push(`${path} : débordement horizontal de ${overflow} px`)
    if (errors.length) problems.push(`${path} : ${errors.join(' | ')}`)
    for (const url of await page.locator('meta[property="og:image"], meta[name="twitter:image"]').evaluateAll(ms => ms.map(m => m.getAttribute('content')!))) {
      previews.set(new URL(url, baseURL).pathname, path)
    }
    page.removeAllListeners('console')
    page.removeAllListeners('pageerror')
  }
  for (const [image, path] of previews) {
    const res = await request.get(image)
    if (res.status() !== 200) problems.push(`${path} : image d’aperçu ${image} en HTTP ${res.status()}`)
  }
  expect(previews.size).toBeGreaterThan(5)
  expect(problems).toEqual([])
})

test('les liens internes de l’accueil, des tarifs et du pied de page mènent quelque part', async ({ page, request }) => {
  const hrefs = new Set<string>()
  for (const path of ['/', '/pricing', '/features']) {
    await page.goto(path)
    for (const href of await page.locator('a[href^="/"]').evaluateAll(as => as.map(a => a.getAttribute('href')!))) {
      hrefs.add(href.split('#')[0] || '/')
    }
  }
  const broken: string[] = []
  for (const href of hrefs) {
    const res = await request.get(href, { maxRedirects: 5 })
    if (res.status() >= 400) broken.push(`${href} : ${res.status()}`)
  }
  expect(broken).toEqual([])
})

test('accueil : le titre, l’essai gratuit et la voiture sont visibles dès l’arrivée, sans vidéo', async ({ page }) => {
  await page.goto('/')
  await refuseCookies(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Donnez envie')
  const hero = page.locator('section[aria-labelledby="hero-title"]')
  await expect(hero.locator('video, button')).toHaveCount(0)
  await expect(hero.getByRole('img', { name: /la même compacte rouge/ })).toBeInViewport()
  const cta = page.locator('#contenu').getByRole('link', { name: 'Essayer gratuitement' }).first()
  await expect(cta).toBeInViewport()
  await expect(page.getByRole('banner').getByRole('link', { name: 'Essai gratuit' }).first()).toBeInViewport()
  await cta.click()
  await expect(page).toHaveURL(/\/signup/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Créer votre compte')
})

test('les notes sont dans la police du site, en vraie italique, sur le site comme à la connexion', async ({ page }) => {
  // Inter, the site's text font, in italic (14/12/2026: the felt marker was judged ugly). The italic
  // face must really load: without it the browser slants the upright letters itself.
  for (const [path, note] of [['/', '#parcours figcaption'], ['/signin', 'aside span']] as const) {
    await page.goto(path)
    const el = page.locator(note).first()
    const style = await el.evaluate(n => ({ family: getComputedStyle(n).fontFamily, style: getComputedStyle(n).fontStyle }))
    expect(style.family).toMatch(/Inter/)
    expect(style.style).toBe('italic')
    // A browser only fetches a face it draws: the sign-in page hides its picture column on a phone.
    if (!(await el.isVisible())) continue
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return [...document.fonts].some(f => /Inter/.test(f.family) && f.style === 'italic' && f.status === 'loaded')
    })
    expect(loaded, `${path} : italique d'Inter chargée`).toBe(true)
  }
})

test('accueil : le chemin des étapes, avec la vidéo récapitulative de chaque langue', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#photos-guidees, #annote-title')).toHaveCount(0)
  await expect(page.locator('#comment-ca-marche, #video, #retouche, #votre-fond, #lot')).toHaveCount(0)
  await expect(page.locator('#parcours ol h3')).toHaveText(['Photographiez', 'Entrez en showroom', 'Signez vos annonces', 'Publiez la vidéo'])
  const video = page.locator('#parcours figure video')
  await video.scrollIntoViewIfNeeded()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true)
  await expect(video).toHaveAttribute('src', '/features/video/recap-fr.mp4')
  // The recap's texts are in the picture: every language has its own.
  for (const locale of ['en', 'es', 'pt', 'it', 'de']) {
    await page.goto(`/${locale}`)
    await expect(page.locator('#parcours ol h3')).toHaveCount(4)
    const own = page.locator('#parcours figure video')
    await expect(own).toHaveAttribute('src', `/features/video/recap-${locale}.mp4`)
    await own.scrollIntoViewIfNeeded()
    await expect.poll(() => own.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true)
  }
})

test('accueil : un comparateur se pilote au clavier', async ({ page }) => {
  await page.goto('/')
  await refuseCookies(page)
  const slider = page.getByRole('slider', { name: "Comparer la photo d'origine et le rendu" }).first()
  const start = Number(await slider.getAttribute('aria-valuenow'))
  await slider.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(slider).not.toHaveAttribute('aria-valuenow', String(start))
})

test('fonctionnalités : le lien « tous les décors » de l’accueil ouvre la galerie, où l’on change de décor', async ({ page }) => {
  await page.goto('/')
  await refuseCookies(page)
  await page.getByRole('link', { name: 'Essayer toutes les voitures sur tous les décors' }).click()
  await expect(page).toHaveURL(/\/features#exemples$/)
  const gallery = page.locator('#exemples')
  await expect(gallery).toBeInViewport()
  const decor = gallery.getByRole('button', { name: /Studio blanc/ })
  await decor.click()
  await expect(decor).toHaveAttribute('aria-pressed', 'true')
  await expect(gallery.getByRole('img', { name: /décor studio blanc/i })).toBeVisible()
})

test('accueil : une ancre du menu tombe sous l’en-tête collant', async ({ page, isMobile }) => {
  await page.goto('/')
  await refuseCookies(page)
  if (isMobile) {
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
    await page.locator('#mobile-menu').getByRole('link', { name: 'FAQ' }).click()
  } else {
    await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'FAQ' }).click()
  }
  await expect(page).toHaveURL(/#faq$/)
  const faq = page.locator('#faq')
  await expect(faq).toBeInViewport()
  await page.waitForTimeout(800) // the smooth scroll settles
  const header = await page.locator('header').first().boundingBox()
  const box = await faq.boundingBox()
  expect(box!.y).toBeGreaterThanOrEqual((header?.height ?? 64) - 2)
  expect(box!.y).toBeLessThan(200)
})

test('accueil et tarifs traduits, site entier en allemand ; les pages en français seul renvoient au français', async ({ request }) => {
  for (const [path, lang] of [
    ['/en', 'en'], ['/es/pricing', 'es'], ['/pt', 'pt'], ['/it/pricing', 'it'],
    // The German edition covers the whole public site, not only home and pricing.
    ['/de', 'de'], ['/de/pricing', 'de'], ['/de/features', 'de'], ['/de/guide', 'de'], ['/de/help', 'de'], ['/de/blog', 'de'],
  ]) {
    const res = await request.get(path, { maxRedirects: 0 })
    expect(res.status(), path).toBe(200)
    expect(await res.text(), path).toContain(`<html lang="${lang}"`)
  }
  // The other pages may be translated one day: a temporary redirect.
  const frenchOnly = await request.get('/en/features', { maxRedirects: 0 })
  expect(frenchOnly.status()).toBe(307)
  expect(frenchOnly.headers()['location']).toMatch(/\/features$/)
})

test('robots.txt et sitemap.xml répondent', async ({ request }) => {
  expect((await request.get('/robots.txt')).status()).toBe(200)
  expect((await request.get('/sitemap.xml')).status()).toBe(200)
})

test('la langue choisie reste, même quand un lien de la page mène à l’accueil français', async ({ page }) => {
  await page.goto('/en')
  await page.goto('/signin')
  // Next.js loads the pages of the links on screen ahead of the click: that must not change the language.
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('ancien nom : ce que le navigateur gardait passe sous le nouveau, sans redemander les cookies', async ({ page, baseURL }) => {
  const consent = encodeURIComponent(JSON.stringify({ version: 'v2', decidedAt: new Date().toISOString(), categories: { necessary: true, marketing: false, analytics: false } }))
  await page.context().addCookies([{ name: 'autostudio_consent', value: consent, url: baseURL! }])
  await page.goto('/robots.txt')
  await page.evaluate(() => {
    localStorage.setItem('autostudio-custom-background', 'ancien fond')
    localStorage.setItem('autostudio-tour-seen', 'ancien')
    localStorage.setItem('virtuauto-tour-seen', 'nouveau')
  })
  await page.goto('/')
  expect(await page.evaluate(() => ({ ...localStorage }))).toMatchObject({ 'virtuauto-custom-background': 'ancien fond', 'virtuauto-tour-seen': 'nouveau' })
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('autostudio')))).toEqual([])
  const cookies = await page.context().cookies()
  expect(cookies.find(c => c.name === 'virtuauto_consent')?.value).toBe(consent)
  expect(cookies.some(c => c.name === 'autostudio_consent')).toBe(false)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('button', { name: /accepter/i })).toHaveCount(0)
})

test('le menu des langues s’ouvre, se parcourt au clavier et change la langue du site', async ({ page, context, baseURL, isMobile }) => {
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'fr', url: baseURL! }])
  await page.goto('/')
  await page.getByRole('button', { name: 'Tout refuser' }).click()
  // Again until the page answers: the server sends the button before its script is ready.
  if (isMobile) await expect(async () => {
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click({ timeout: 1_000 })
    await expect(page.locator('#mobile-menu')).toBeVisible({ timeout: 1_000 })
  }).toPass()
  const button = page.locator('header [data-language]:visible')
  const list = page.locator('header').getByRole('menu', { name: 'Langue' })
  await expect(async () => {
    await button.click({ timeout: 1_000 })
    await expect(list).toBeVisible({ timeout: 1_000 })
  }).toPass()
  await expect(list.getByRole('menuitemradio')).toHaveCount(6)
  await expect(list.getByRole('menuitemradio', { name: 'Français' })).toBeFocused()
  // Escape closes the list only: on a phone, the menu around it stays open.
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(button).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('d')
  await expect(list.getByRole('menuitemradio', { name: 'Deutsch' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.waitForURL('**/de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
})
