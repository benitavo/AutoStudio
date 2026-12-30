import { expect, type Locator, type Page } from '@playwright/test'
import dotenv from 'dotenv'
import { Client } from 'pg'

// The tests read what the app writes in the database (verification and reset links, credits),
// as the emails are only logged in local development. Only this machine's database is accepted,
// like scripts/local-db.ts: the shared one named in .env is never touched.
dotenv.config({ path: '.env.local', override: true, quiet: true })

export function localDatabaseUrl(): string {
  const url = process.env.DATABASE_URL ?? ''
  let host = ''
  try {
    host = new URL(url).hostname
  } catch {}
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error(`DATABASE_URL de .env.local doit viser cette machine (localhost), pas « ${host || 'rien'} ».`)
  }
  return url
}

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: localDatabaseUrl() })
  await client.connect()
  try {
    return (await client.query(sql, params)).rows as T[]
  } finally {
    await client.end()
  }
}

/** The latest token of a kind ('verify' or 'reset') for an address, as the emailed link carries it. */
export async function tokenFor(kind: 'verify' | 'reset', email: string): Promise<string> {
  const rows = await query<{ token: string }>(
    'SELECT token FROM "VerificationToken" WHERE identifier = $1 ORDER BY expires DESC LIMIT 1',
    [`${kind}:${email}`],
  )
  if (!rows[0]) throw new Error(`aucun jeton ${kind} pour ${email}`)
  return rows[0].token
}

export async function creditsOf(email: string): Promise<{ monthly: number; bonus: number }> {
  const rows = await query<{ monthly: number; bonus: number }>(
    `SELECT w."monthlyCredits" AS monthly, w."bonusCredits" AS bonus
       FROM "Workspace" w
       JOIN "WorkspaceMember" m ON m."workspaceId" = w.id
       JOIN "User" u ON u.id = m."userId"
      WHERE u.email = $1`,
    [email],
  )
  if (!rows[0]) throw new Error(`aucun espace pour ${email}`)
  return rows[0]
}

/** Removes an account made by a test, with its workspace (members, photos and ledger cascade). */
export async function deleteAccount(email: string): Promise<void> {
  await query(
    `DELETE FROM "Workspace" WHERE id IN (
       SELECT m."workspaceId" FROM "WorkspaceMember" m JOIN "User" u ON u.id = m."userId" WHERE u.email = $1)`,
    [email],
  )
  await query('DELETE FROM "VerificationToken" WHERE identifier IN ($1, $2)', [`verify:${email}`, `reset:${email}`])
  await query('DELETE FROM "User" WHERE email = $1', [email])
}

/** Forgets this machine's recent sign-ups in the sign-up limit (5 an hour per connection,
 *  api/auth/register): each run of the suite creates two accounts, so a third run within the hour
 *  was refused (« Trop de comptes créés depuis cette connexion »). Local database only. */
export async function resetSignupLimit(): Promise<void> {
  await query(`DELETE FROM "RateLimitHit" WHERE key LIKE 'register:%'`)
}

/** Answers the cookie banner (refuse all) when it shows, so it never covers a button. */
export async function refuseCookies(page: Page): Promise<void> {
  const refuse = page.getByRole('button', { name: 'Tout refuser' })
  if (await refuse.isVisible().catch(() => false)) await refuse.click()
}

/** Console errors of a page, minus the dev server's own noise. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`))
  page.on('console', msg => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    // Next's dev overlay and HMR, and the analytics that are off in development.
    if (/\[HMR\]|webpack-hmr|Download the React DevTools|posthog|Failed to load resource: net::ERR_ABORTED/i.test(text)) return
    errors.push(text)
  })
  return errors
}

/** Chooses in one of our lists (Select.tsx): it opens, then the line is pressed. */
export async function pickIn(list: Locator, line: string) {
  await list.click()
  await expect(list).toHaveAttribute('aria-expanded', 'true')
  await list.page().getByRole('option', { name: line, exact: true }).click()
  await expect(list).toContainText(line)
}

/** Waits until React answers on the page: signing in and out load a whole new document, whose buttons
 *  show a moment before they work (seconds on the dev server, which compiles as it goes). */
export async function ready(page: Page, selector = '#contenu :is(button, input, a)'): Promise<void> {
  await page.waitForFunction(s => {
    const el = document.querySelector(s)
    return !!el && Object.keys(el).some(k => k.startsWith('__reactProps'))
  }, selector, { timeout: 60_000 })
}
