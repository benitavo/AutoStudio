import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import sharp from 'sharp'
import { collectErrors, deleteAccount, query, ready } from './helpers'

// « Créer » in the six languages, on a small phone and on a large screen: every choice can be taken,
// every list opens inside the screen and holds what it should, nothing overflows, and no text stays
// in French. Nothing is made, so nothing is spent. E2E_SHOTS: a folder where each page is saved.
const LANGUAGES = ['fr', 'en', 'es', 'pt', 'it', 'de'] as const
const password = 'Langues-2026'
const email = `langues-${Date.now()}@virtuauto.local`
const id = (name: string) => `e2e-langues-${name}-${email}`
const CAR = path.join(__dirname, '..', 'scripts', 'marketing', 'sources', 'x-trail')

const flat = (s: string) => s.replace(/[\u00a0\u202f\s]+/g, ' ').trim()
/** The French texts a language says otherwise: one of them on the page was forgotten. */
function frenchOf(language: string): Set<string> {
  const texts = Object.entries(JSON.parse(readFileSync(path.join(__dirname, '..', 'messages', 'ui', `${language}.json`), 'utf8')) as Record<string, string>)
  const theirs = new Set(texts.map(([, v]) => flat(v)))
  return new Set(texts.map(([k]) => flat(k)).filter(k => k.length > 3 && !theirs.has(k)))
}

test.beforeAll(async () => {
  const [user, workspace] = [id('user'), id('ws')]
  await query(`INSERT INTO "User" (id, email, name, password, phone, "emailVerified", "updatedAt") VALUES ($1, $2, 'Camille Langues', $3, '0612345678', NOW(), NOW())`, [user, email, await bcrypt.hash(password, 10)])
  await query(`INSERT INTO "Workspace" (id, name, slug, "monthlyCredits", "bonusCredits", "renewalDate", "updatedAt") VALUES ($1, 'Garage', $1, 2, 40, NOW() + interval '1 month', NOW())`, [workspace])
  await query(`INSERT INTO "WorkspaceMember" (id, "workspaceId", "userId", role) VALUES ($1, $2, $3, 'OWNER')`, [id('member'), workspace, user])
  for (const [file, view] of [['1-trois-quarts-avant-gauche', 'trois-quarts-avant-gauche'], ['2-avant', 'avant'], ['3-profil-droit', 'profil-droit']]) {
    const picture = await sharp(readFileSync(path.join(CAR, `${file}.jpg`))).resize(900).jpeg().toBuffer()
    await query(
      `INSERT INTO "Photo" (id, "workspaceId", "originalUrl", "enhancedUrl", "thumbnailUrl", status, "styleUsed", "toolsUsed", "generationInput", "createdAt", "updatedAt")
       VALUES ($1, $2, 'car-direct-upload', $3, $3, 'ENHANCED', 'studio-blanc', '["gemini_background_swap"]', $4, NOW(), NOW())`,
      [id(view), workspace, `data:image/jpeg;base64,${picture.toString('base64')}`, JSON.stringify({ roomView: view })],
    )
  }
})
test.afterAll(() => deleteAccount(email))

const say = (language: string, french: string): string =>
  language === 'fr' ? french : JSON.parse(readFileSync(path.join(__dirname, '..', 'messages', 'ui', `${language}.json`), 'utf8'))[french]

/** Signs in, in a language, and waits for « Créer » to answer. */
async function open(page: Page, context: BrowserContext, baseURL: string, language: string) {
  await context.addCookies([{ name: 'NEXT_LOCALE', value: language, url: baseURL }])
  await page.goto('/signin?callbackUrl=/app/create')
  await ready(page)
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.locator('form button[type=submit]').click()
  await expect(page).toHaveURL(/^[^?]*\/app\/create/, { timeout: 60_000 })
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  await ready(page, '#creer-goal input')
  await ready(page, '#creer-words summary')
}

for (const language of LANGUAGES) {
  test(`« Créer » en ${language} : chaque choix, chaque liste, chaque texte`, async ({ page, context, baseURL }) => {
    test.setTimeout(240_000)
    const errors = collectErrors(page)
    await open(page, context, baseURL!, language)

    const forgotten = language === 'fr' ? new Set<string>() : frenchOf(language)
    const problems: string[] = []
    const read = async (where: string) => {
      const seen = await page.evaluate(() => {
        const out: string[] = []
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('script, style')) continue
          for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent?.trim()) out.push(n.textContent)
          for (const a of ['aria-label', 'title', 'alt', 'placeholder']) { const v = el.getAttribute(a); if (v) out.push(v) }
        }
        return { texts: out, over: document.documentElement.scrollWidth - window.innerWidth,
          // Words wider than the box of their choice or button.
          cut: [...document.querySelectorAll<HTMLElement>('#contenu label, #contenu button')].filter(e => e.offsetWidth > 1 && e.scrollWidth > e.clientWidth + 1).map(e => e.innerText) }
      })
      if (seen.over > 0) problems.push(`${where} : débordement de ${seen.over} px`)
      for (const t of new Set(seen.cut.map(flat))) problems.push(`${where} : « ${t} » dépasse de son cadre`)
      for (const t of new Set(seen.texts.map(flat))) if (forgotten.has(t)) problems.push(`${where} : « ${t} » resté en français`)
    }

    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 900 })
      await page.evaluate(() => document.querySelectorAll('#contenu details').forEach(d => { (d as HTMLDetailsElement).open = true }))
      // The film's own part, with its pictures.
      const tiles = page.locator('#creer-library li button[aria-pressed="false"]')
      for (let left = await tiles.count(); left > 0; left--) await tiles.first().click()
      await page.evaluate(() => document.querySelectorAll('#contenu details').forEach(d => { (d as HTMLDetailsElement).open = true }))
      await read(`${width}, page ouverte`)
      if (process.env.E2E_SHOTS) {
        mkdirSync(process.env.E2E_SHOTS, { recursive: true })
        await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `creer-${language}-${width}.png`), fullPage: true, scale: 'css' })
      }

      // Each choice of each group.
      const groups = page.locator('#contenu [role=radiogroup], #contenu fieldset')
      const names = await page.locator('#contenu input[type=radio]').evaluateAll(els => [...new Set(els.map(e => (e as HTMLInputElement).name))])
      expect(names.length + await groups.count()).toBeGreaterThan(6)
      for (const name of names) {
        if (name.includes('goal') || name.includes('objectif')) continue // taken last: it changes what the page holds
        const radios = page.locator(`#contenu input[type=radio][name="${name}"]`)
        for (let i = 0; i < await radios.count(); i++) {
          await radios.nth(i).press('Space')
          if (!await radios.nth(i).isChecked()) problems.push(`${width} : choix ${i + 1} de « ${name} » refusé`)
        }
      }

      // Each list: whole on the screen, every line of the short ones chosen in turn.
      const lists = page.locator('#contenu button[role=combobox], #contenu [role=combobox][aria-haspopup=listbox]')
      const unfold = page.locator('#creer-car button').filter({ hasNot: page.locator('svg') }).first()
      if (width === 360 && await lists.count() < 3 && await unfold.count()) await unfold.click()
      const total = await lists.count()
      expect(total).toBeGreaterThan(2)
      for (let i = 0; i < total; i++) {
        const list = lists.nth(i)
        if (await list.isDisabled()) continue
        const label = await list.getAttribute('aria-label') ?? `liste ${i + 1}`
        await list.scrollIntoViewIfNeeded()
        await list.click()
        const box = await page.getByRole('listbox').boundingBox()
        const lines = page.getByRole('option')
        const count = await lines.count()
        if (!box || box.y < 0 || box.x < 0 || box.x + box.width > width) problems.push(`${width} : la liste « ${label} » sort de l'écran`)
        if (count < 2) problems.push(`${width} : la liste « ${label} » n'a que ${count} ligne`)
        await read(`${width}, liste « ${label} »`)
        await page.keyboard.press('Escape')
        for (const n of count <= 12 ? Array.from({ length: count }, (_, k) => k) : [1, Math.floor(count / 2)]) {
          await list.click()
          const line = flat(await lines.nth(n).innerText())
          await lines.nth(n).click()
          if (!flat(await list.innerText()).includes(line)) problems.push(`${width} : « ${line} » n'est pas retenu dans « ${label} »`)
        }
      }
      await read(`${width}, choix faits`)

      const goals = page.locator('#creer-goal input[type=radio]')
      for (let i = await goals.count() - 1; i >= 0; i--) {
        await goals.nth(i).press('Space')
        await read(`${width}, objectif ${i + 1}`)
      }
    }
    expect([...new Set(problems)]).toEqual([])
    expect(errors).toEqual([])
  })
}

// One real film per language, no setting used twice: format, writing style, voice, music, movement.
// The text is typed and the voice played (fake-speech.cjs): nothing is spent. E2E_SHOTS keeps the films.
const FILMS: Record<string, string[]> = {
  fr: ['Voici un SUV familial né pour la route.', 'Sa face avant ne passe pas inaperçue.', 'Un profil à découvrir chez nous, dès aujourd’hui.'],
  en: ['Here is a family SUV made for the road.', 'You will not miss that front end.', 'Come and see it for yourself today.'],
  es: ['Este es un SUV familiar hecho para viajar.', '¡Qué frontal tan reconocible, señores!', 'Venga a verlo hoy mismo al concesionario.'],
  pt: ['Eis um SUV familiar feito para a estrada.', 'A frente não passa despercebida, não é?', 'Venha vê-lo já hoje: a sua próxima viagem começa aqui.'],
  it: ['Ecco un SUV di famiglia nato per la strada.', 'Il frontale è già una firma: così è più bello.', 'Venga a vederlo già oggi in concessionaria.'],
  de: ['Hier ist ein Familien-SUV für jede Straße.', 'Diese Front übersieht man natürlich nicht.', 'Schauen Sie ihn sich noch heute bei uns an.'],
}
LANGUAGES.forEach((language, i) => {
  test(`film réel en ${language}`, async ({ page, context, baseURL }) => {
    test.setTimeout(200_000)
    await open(page, context, baseURL!, language)
    await page.locator('#contenu details').evaluateAll(all => all.forEach(d => { (d as HTMLDetailsElement).open = true }))
    const tiles = page.locator('#creer-library li button[aria-pressed="false"]')
    for (let left = await tiles.count(); left > 0; left--) await tiles.first().click()
    const search = page.locator('#creer-car [role=combobox]').first()
    await search.fill('clio 2019')
    await search.press('Enter')
    for (const [name, at] of [['destination', i], ['voice', i]] as const) await page.locator(`#contenu input[type=radio][name="${name}"]`).nth(at).press('Space')
    const boxes = page.locator('#creer-words textarea')
    await expect(boxes).toHaveCount(3)
    for (let n = 0; n < 3; n++) await boxes.nth(n).fill(FILMS[language][n])
    for (const group of await page.locator('#contenu [role=radiogroup]').all()) {
      const radios = group.locator('input[type=radio]')
      const name = await radios.first().getAttribute('name').catch(() => null)
      if (!name || /destination|voice|goal|length|business/.test(name)) continue
      await radios.nth(i % await radios.count()).press('Space')
    }
    const answer = page.waitForResponse(r => r.url().endsWith('/api/presentation-video') && r.request().method() === 'POST', { timeout: 90_000 })
    await page.getByRole('button', { name: say(language, 'Créer la vidéo'), exact: true }).filter({ visible: true }).click()
    const res = await answer
    const sent = res.request().postDataJSON()
    console.log(language, res.status(), JSON.stringify({ format: sent.format, locale: sent.locale, voice: sent.voiceId, music: sent.musicId, level: sent.musicLevel, moves: sent.lines?.map((l: { settings?: { move: string } }) => l.settings?.move) }))
    expect(res.status()).toBe(200)
    expect(sent.locale).toBe(language)
    const film = page.locator('video').first()
    await expect(film).toBeVisible()
    if (process.env.E2E_SHOTS) {
      const url = (await film.getAttribute('src'))!
      const bytes = url.startsWith('data:') ? Buffer.from(url.split(',')[1], 'base64') : await (await page.request.get(url)).body()
      writeFileSync(path.join(process.env.E2E_SHOTS, `film-${language}.mp4`), bytes)
    }
  })
})
