// Offline checks of the interface's translations (messages/ui/*.json, see src/i18n/tr-core.ts):
// every tr('…') of the code exists in each language, the languages hold the same texts, and a
// translation keeps no placeholder its French text doesn't have. Also the home page's keyed
// messages (messages/*.json). No network, no database.
//   npx tsx scripts/check-translations.ts            the check
//   npx tsx scripts/check-translations.ts --missing  the texts to translate, as JSON
//   npx tsx scripts/check-translations.ts --write    updates src/i18n/public-texts.json, then checks
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import ts from 'typescript'
import { GERMAN_PATHS, routing } from '../src/i18n/routing-config'

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'generated' ? [] : sources(p)
    return /\.tsx?$/.test(e.name) ? [p] : []
  })
}

// Every string that can reach tr(): tr('a'), tr(x ? 'a' : 'b'), tr(data.error ?? 'a'), and the texts
// kept in lists for a later tr(variable), marked trKey('a') (src/i18n/tr-core.ts).
const used = new Map<string, Set<string>>()
for (const file of sources('src')) {
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const collect = (n: ts.Expression) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) { if (n.text) used.set(n.text, (used.get(n.text) ?? new Set()).add(file)) }
    else if (ts.isConditionalExpression(n)) { collect(n.whenTrue); collect(n.whenFalse) }
    else if (ts.isBinaryExpression(n)) { collect(n.left); collect(n.right) }
  }
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ['tr', 'trKey'].includes(n.expression.getText()) && n.arguments[0]) collect(n.arguments[0])
    ts.forEachChild(n, visit)
  }
  visit(sf)
}

// The texts sent to the browser on the public site (src/i18n/public-texts.json, read by
// RootDocument): those of the client components its pages reach, and of the routes they call. The
// others are translated on the server. The browser used to receive the whole application's: half of
// the weight of every page outside French.
const resolveImport = (from: string, name: string): string | null => {
  const base = name.startsWith('@/') ? join('src', name.slice(2)) : name.startsWith('.') ? join(dirname(from), name) : null
  return base && ([base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(p => existsSync(p) && statSync(p).isFile() && /\.tsx?$/.test(p)) ?? null)
}
const onClient = new Map<string, boolean>()
const walk = (file: string, client: boolean) => {
  const code = readFileSync(file, 'utf8')
  client ||= /^\s*(\/\/.*\n\s*)*['"]use client['"]/.test(code)
  if (onClient.get(file) === true || onClient.get(file) === client) return
  onClient.set(file, client)
  for (const m of code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const next = resolveImport(file, m[1])
    if (next) walk(next, client)
  }
}
for (const file of [...sources(join('src', 'app', '[locale]')), join('src', 'components', 'RootDocument.tsx'), ...sources(join('src', 'app', 'v'))]) walk(file, false)
const ROUTES = ['contact', 'unsubscribe', 'v'].map(r => join('src', 'app', 'api', r) + sep)
// A server file's trKey('…') lists may be handed to a client component that translates them.
const lists = (file: string) => onClient.get(file) === false && /\btrKey\(/.test(readFileSync(file, 'utf8'))
const PUBLIC_TEXTS = join('src', 'i18n', 'public-texts.json')
const publicTexts = [...used].filter(([, files]) => [...files].some(f => onClient.get(f) || lists(f) || ROUTES.some(r => f.startsWith(r)))).map(([k]) => k).sort()
if (process.argv.includes('--write')) writeFileSync(PUBLIC_TEXTS, JSON.stringify(publicTexts, null, 1) + '\n')

const languages = routing.locales.filter(l => l !== 'fr')

// The pages written in French only for the other languages, that the German edition has too
// (GERMAN_PATHS): a text used by them alone is required in German only. A text one of them shares
// with a page of every language is required everywhere.
const MARKETING = join('src', 'app', '[locale]', '(marketing)')
// With the components only those pages use: the legal pages' layout, the user guide's parts.
const GERMAN_ONLY_DIRS = [...GERMAN_PATHS.map(p => join(MARKETING, p)), join('src', 'components', 'legal'), join('src', 'components', 'guide')]
const germanOnly = (file: string) => GERMAN_ONLY_DIRS.some(d => file.startsWith(d + sep))
// A text this scan does not see used (passed through a variable or a component's prop) and written
// in German alone belongs to a German page too.
const requiredIn = (k: string): readonly string[] => used.has(k)
  ? ([...used.get(k)!].every(germanOnly) ? ['de'] : languages)
  : (languages.some(l => l !== 'de' && k in dicts[l]) ? languages : ['de'])
const where = (k: string) => [...(used.get(k) ?? [])][0]
const dicts = Object.fromEntries(languages.map(l => [l, read(`messages/ui/${l}.json`) as Record<string, string>]))

if (process.argv.includes('--missing')) {
  console.log(JSON.stringify([...used.keys()].filter(k => requiredIn(k).some(l => !(k in dicts[l]))), null, 1))
  process.exit(0)
}

const problems: string[] = []
if (JSON.stringify(read(PUBLIC_TEXTS)) !== JSON.stringify(publicTexts)) problems.push(`${PUBLIC_TEXTS} n'est plus à jour : npx tsx scripts/check-translations.ts --write`)
const placeholders = (s: string) => new Set(s.match(/\{\d\}/g) ?? [])
const all = new Set([...used.keys(), ...languages.flatMap(l => Object.keys(dicts[l]))])
for (const l of languages) {
  for (const k of all) {
    if (!requiredIn(k).includes(l)) continue
    const v = dicts[l][k]
    if (!v) { problems.push(`${l} : manque « ${k} »${used.has(k) ? ` (${where(k)})` : ''}`); continue }
    for (const p of placeholders(v)) if (!placeholders(k).has(p)) problems.push(`${l} : ${p} inconnu dans « ${v} »`)
  }
}

// The home page: the same keys in every language.
const flat = (o: unknown, at = ''): string[] => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => flat(v, `${at}.${k}`)) : [at])
const fr = flat(read('messages/fr.json')).sort()
for (const l of languages) {
  const own = new Set(flat(read(`messages/${l}.json`)))
  for (const k of fr) if (!own.has(k)) problems.push(`messages/${l}.json : manque ${k}`)
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`check-translations: OK (${used.size} textes, ${languages.length} langues)`)
