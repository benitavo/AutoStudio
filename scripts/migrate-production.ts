// Applies the pending Prisma migrations during the production build, before the new code goes
// live: on Vercel the production DATABASE_URL is a sensitive variable, readable by the build only,
// so nobody can run `migrate deploy` by hand. Skipped everywhere but a Vercel production build.
//
// It exists because of 2026-12-11: the production database had been created without Prisma's
// migration history, later migrations were never applied, and every sign-up failed on a missing
// table. For such a database (P3005 for Prisma) the script works out which migrations the tables
// already reflect and records them as applied. Anything in between — half of a migration there —
// stops the build, and the version already online stays online.

import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const MIGRATIONS_DIR = path.join(process.cwd(), 'prisma', 'migrations')

/** The direct connection: migrations take a lock, which a pooled connection may not hold. */
function directUrl(url: string): string {
  return url.replace('@pooled.db.prisma.io', '@db.prisma.io')
}

function prisma(args: string[], url: string) {
  execFileSync(process.execPath, [path.join('node_modules', 'prisma', 'build', 'index.js'), ...args], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  })
}

/** What a migration adds, as "table" or "table.column". */
export function additions(sql: string): string[] {
  const found: string[] = []
  for (const [, table, body] of sql.matchAll(/CREATE TABLE "(\w+)" \(([\s\S]*?)\n\);/g)) {
    found.push(table)
    for (const [, column] of body.matchAll(/^\s+"(\w+)" /gm)) found.push(`${table}.${column}`)
  }
  for (const [, table, body] of sql.matchAll(/ALTER TABLE "(\w+)"([^;]*);/g)) {
    for (const [, column] of body.matchAll(/ADD COLUMN\s+"(\w+)"/g)) found.push(`${table}.${column}`)
  }
  return found
}

async function main() {
  if (process.env.VERCEL_ENV !== 'production') return
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing from the production build')
  const url = directUrl(process.env.DATABASE_URL)

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20_000 })
  await client.connect()
  let history: boolean
  const present = new Set<string>()
  try {
    const { rows } = await client.query<{ t: string; c: string }>(
      `select table_name t, column_name c from information_schema.columns where table_schema = 'public'`,
    )
    for (const { t, c } of rows) present.add(t).add(`${t}.${c}`)
    history = present.has('_prisma_migrations')
  } finally {
    await client.end()
  }

  if (!history && present.size > 0) {
    console.log('[migrate] tables without a migration history: working out what is already applied')
    const migrations = readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()
    const applied: string[] = []
    let pendingSeen = false
    for (const name of migrations) {
      const wanted = additions(readFileSync(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8'))
      const missing = wanted.filter(w => !present.has(w))
      const isApplied = wanted.length > 0 && missing.length === 0
      const isPending = missing.length === wanted.length
      if (!isApplied && !isPending) throw new Error(`[migrate] ${name} is only half there, missing: ${missing.join(', ')}`)
      // Prisma applies migrations in order: an applied one after a pending one needs a human.
      if (isApplied && pendingSeen) throw new Error(`[migrate] ${name} is applied but an earlier migration is not`)
      if (isApplied) applied.push(name)
      else pendingSeen = true
      console.log(`[migrate] ${name}: ${isApplied ? 'already there' : 'to apply'}`)
    }
    for (const name of applied) prisma(['migrate', 'resolve', '--applied', name], url)
  }

  prisma(['migrate', 'deploy'], url)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
