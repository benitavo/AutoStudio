// Applies the pending Prisma migrations during the production build, before the new code goes
// live: on Vercel the production DATABASE_URL is a sensitive variable, readable by the build only,
// so nobody can run `migrate deploy` by hand. Skipped everywhere but a Vercel production build.
//
// It exists because of 2026-12-11: later migrations were never applied to the production database,
// and every sign-up failed on a missing table. That database predates the baseline migration: its
// history names two migrations since removed from the repository, so `migrate deploy` tried to
// create every table again. The script works out which unrecorded migrations the database already
// reflects and records them as applied. Anything in between — half of a migration there — stops
// the build before anything is written, and the version already online stays online.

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

/** The values of the enums a migration creates, as "Enum.VALUE". */
export function enumValues(sql: string): string[] {
  const found: string[] = []
  for (const [, name, values] of sql.matchAll(/CREATE TYPE "(\w+)" AS ENUM \(([^)]*)\)/g)) {
    for (const [, value] of values.matchAll(/'([^']+)'/g)) found.push(`${name}.${value}`)
  }
  return found
}

async function main() {
  if (process.env.VERCEL_ENV !== 'production') return
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing from the production build')
  const url = directUrl(process.env.DATABASE_URL)

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20_000 })
  await client.connect()
  const present = new Set<string>()
  const enums = new Set<string>()
  const recorded = new Set<string>()
  try {
    const { rows } = await client.query<{ t: string; c: string }>(
      `select table_name t, column_name c from information_schema.columns where table_schema = 'public'`,
    )
    for (const { t, c } of rows) present.add(t).add(`${t}.${c}`)
    const values = await client.query<{ t: string; v: string }>(
      `select t.typname t, e.enumlabel v from pg_enum e join pg_type t on t.oid = e.enumtypid`,
    )
    for (const { t, v } of values.rows) enums.add(`${t}.${v}`)
    if (present.has('_prisma_migrations')) {
      const done = await client.query<{ name: string }>(
        `select migration_name name from "_prisma_migrations" where finished_at is not null and rolled_back_at is null`,
      )
      for (const { name } of done.rows) recorded.add(name)
    }
  } finally {
    await client.end()
  }

  if (present.size > 0) {
    console.log(`[migrate] recorded: ${[...recorded].join(', ') || 'none'}`)
    const migrations = readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()
    const reflected: string[] = []
    const problems: string[] = []
    let pendingSeen = false
    for (const name of migrations) {
      if (recorded.has(name)) continue
      const sql = readFileSync(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8')
      const wanted = additions(sql)
      const missing = wanted.filter(w => !present.has(w))
      const isReflected = wanted.length > 0 && missing.length === 0
      if (isReflected) {
        const lacking = enumValues(sql).filter(v => !enums.has(v))
        if (lacking.length > 0) problems.push(`${name}: enum values missing: ${lacking.join(', ')}`)
        // Prisma applies migrations in order: one already there after a pending one needs a human.
        if (pendingSeen) problems.push(`${name} is already there but an earlier migration is not`)
        reflected.push(name)
      } else {
        if (missing.length < wanted.length) problems.push(`${name} is only half there, missing: ${missing.join(', ')}`)
        pendingSeen = true
      }
      console.log(`[migrate] ${name}: ${isReflected ? 'already there' : 'to apply'}`)
    }
    if (problems.length > 0) throw new Error(`[migrate] stopped, nothing written:\n${problems.join('\n')}`)
    for (const name of reflected) prisma(['migrate', 'resolve', '--applied', name], url)
  }

  prisma(['migrate', 'deploy'], url)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
