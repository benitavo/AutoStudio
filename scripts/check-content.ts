// Offline check of the blog and the photo guides in every language (content/blog, content/guides
// and their <locale> folders). Loading them runs the build's own checks (frontmatter, no H1, links
// between pages of a language, guide images, one version per language and subject); this adds what
// the build does not see: links from an article to a guide, the article's image, the house style
// in the new pages (no em dash, a FAQ, a closing call to action), and subjects missing a language.
//   npx tsx scripts/check-content.ts          the check
//   npx tsx scripts/check-content.ts --list   the subjects and their languages
//   CONTENT_LOCALES=en npx tsx scripts/check-content.ts   English pages only
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getAllArticlesUnfiltered, contentLocales } from '../src/lib/blog'
import { getAllGuidesUnfiltered } from '../src/lib/guides'
import { routing, localizedPath, type Locale } from '../src/i18n/routing-config'

const problems: string[] = []
const warnings: string[] = []

let articles: ReturnType<typeof getAllArticlesUnfiltered>
let guides: ReturnType<typeof getAllGuidesUnfiltered>
try {
  articles = getAllArticlesUnfiltered()
  guides = getAllGuidesUnfiltered()
} catch (e) {
  console.error(`check-content: ${(e as Error).message}`)
  process.exit(1)
}

const htmlOf = (segments: { type: string; html?: string; items?: { answerHtml: string }[] }[]) =>
  segments.map(s => s.html ?? s.items?.map(i => i.answerHtml).join(' ') ?? '').join('\n')

// Every internal link of a page, checked against the pages of its language.
const slugs = (l: Locale) => ({
  [`${localizedPath('/blog', l)}/`]: new Set(articles.filter(a => a.frontmatter.lang === l).map(a => a.frontmatter.slug)),
  [`${localizedPath('/guides', l)}/`]: new Set(guides.filter(g => g.frontmatter.lang === l).map(g => g.frontmatter.slug)),
})
const allTargets = Object.assign({}, ...routing.locales.map(slugs)) as Record<string, Set<string>>
const prefixes = Object.keys(allTargets).sort((a, b) => b.length - a.length)

function checkLinks(where: string, lang: Locale, html: string) {
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
    if (/^https?:|^mailto:|^#/.test(href)) continue
    const prefix = prefixes.find(p => href.startsWith(p))
    if (prefix) {
      const slug = href.slice(prefix.length).replace(/[/#?].*$/, '')
      if (!allTargets[prefix].has(slug)) problems.push(`${where}: lien mort ${href}`)
      const linkLang = (prefix.match(/^\/(en|es|pt|it|de)\//)?.[1] ?? 'fr') as Locale
      if (linkLang !== lang) problems.push(`${where}: lien vers une autre langue ${href}`)
    } else if (lang !== 'fr' && !/^\/(signup|signin|contact|pricing|en|es|pt|it|de)(\/|$|#)/.test(href)) {
      warnings.push(`${where}: lien ${href} (page française ?)`)
    }
  }
}

// The house style applies to the pages written since the multilingual content (17/12/2026): every
// page of another language, and the French pages of that date or later. The older French pages got
// a ref on 28/12/2026 for their German version, and keep their wording.
const isNew = (lang: Locale, ref: string | undefined, date: string) => lang !== 'fr' || (!!ref && date >= '2026-12-17')

for (const a of articles) {
  const { lang, slug, image, ref, title, description, date } = a.frontmatter
  const where = `blog/${lang === 'fr' ? '' : `${lang}/`}${slug}.md`
  const html = htmlOf(a.segments as never)
  checkLinks(where, lang, html)
  if (!existsSync(join(process.cwd(), 'public', image))) problems.push(`${where}: image introuvable ${image}`)
  if (isNew(lang, ref, String(date))) {
    if (`${title}${description}${html}`.includes('—')) problems.push(`${where}: tiret cadratin (—)`)
    if (a.faqItems.length < 3) problems.push(`${where}: ${a.faqItems.length} question(s) dans la FAQ (3 minimum)`)
    if (!a.segments.some(s => s.type === 'cta')) problems.push(`${where}: pas d'appel à l'action final (paragraphe en italique)`)
    if (title.length > 70) warnings.push(`${where}: titre de ${title.length} caractères`)
    if (description.length > 165) problems.push(`${where}: description de ${description.length} caractères (165 maximum)`)
  }
}

for (const g of guides) {
  const { lang, slug, ref, title, description, date } = g.frontmatter
  const where = `guides/${lang === 'fr' ? '' : `${lang}/`}${slug}.md`
  const html = htmlOf(g.segments as never)
  checkLinks(where, lang, html)
  if (isNew(lang, ref, String(date))) {
    if (`${title}${description}`.includes('—')) problems.push(`${where}: tiret cadratin (—)`)
    if (g.faqItems.length < 3) problems.push(`${where}: ${g.faqItems.length} question(s) dans la FAQ (3 minimum)`)
    if (!g.segments.some(s => s.type === 'cta')) problems.push(`${where}: pas d'appel à l'action final (paragraphe en italique)`)
  }
}

// Subjects written in some languages only.
const groups = new Map<string, Set<Locale>>()
for (const p of [...articles.map(a => ({ kind: 'blog', ...a.frontmatter })), ...guides.map(g => ({ kind: 'guides', ...g.frontmatter }))]) {
  if (!p.ref) continue
  const key = `${p.kind}:${p.ref}`
  groups.set(key, (groups.get(key) ?? new Set()).add(p.lang))
}
for (const [key, langs] of groups) {
  const missing = contentLocales().filter(l => !langs.has(l))
  if (missing.length) warnings.push(`${key}: manque ${missing.join(', ')}`)
}

if (process.argv.includes('--list')) {
  for (const [key, langs] of [...groups].sort()) console.log(`${key}  ${[...langs].join(' ')}`)
}
const count = (l: Locale) => `${l} ${articles.filter(a => a.frontmatter.lang === l).length}/${guides.filter(g => g.frontmatter.lang === l).length}`
for (const w of warnings) console.log(`avertissement  ${w}`)
if (problems.length) {
  for (const p of problems) console.error(`ERREUR  ${p}`)
  console.error(`check-content: ${problems.length} problème(s)`)
  process.exit(1)
}
console.log(`check-content: OK (articles/guides : ${contentLocales().map(count).join(', ')})`)
