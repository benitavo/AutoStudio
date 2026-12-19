import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { parseArticleBody, getAllArticlesUnfiltered, contentLocales, type BlogSegment, type LinkTargets } from './blog'
import type { FaqItem } from './markdown'
import { routing, localizedPath, type Locale } from '@/i18n/routing-config'
import { trKey } from '@/i18n/tr-core'

export { SITE_URL } from './site-config'

// The SEO guides for car dealers (/guides, content/guides/*.md), on the model of Florelis's:
// each guide answers one query dealers actually type (found in Google's French autocomplete,
// `keyword`, never shown) and goes live on its `date`. A guide whose date has not come yet is
// neither listed, nor in the sitemap, nor served, so a batch written at once is published two or
// three a week.
//
// Everything is checked when the files are read, so a broken guide fails the build: frontmatter,
// no H1 in the body (the page renders `title`), internal links to guides and blog articles, the
// illustration file, and no em dash (the house style uses commas, colons and parentheses).
//
// French guides sit in content/guides, the other languages in content/guides/<locale>, each written
// for its own market (own slug and keyword); `ref` ties the versions of one subject together for
// hreflang and the language menu. `categorie` is always one of the French category names below,
// shown translated.

const DIR = path.join(process.cwd(), 'content/guides')
const guidesDir = (locale: Locale) => (locale === 'fr' ? DIR : path.join(DIR, locale))

export interface GuideFrontmatter {
  title: string
  meta_title: string
  slug: string
  description: string
  keyword: string
  keywords_secondaires: string[]
  categorie: GuideCategory
  date: string
  temps_lecture: number
  auteur: string
  image: string
  image_alt: string
  /** What the illustration is, said under it: a real AutoStudio render, or the photo before. */
  image_legende: string
  /** Same value in every language version of a subject; absent on a subject written in one language. */
  ref?: string
  /** The language, from the folder the file is in. */
  lang: Locale
}

export interface GuideArticle {
  frontmatter: GuideFrontmatter
  segments: BlogSegment[]
  faqItems: FaqItem[]
}

/** The categories, in the order the index lists them; the French names, shown with tr(). */
export const GUIDE_CATEGORIES = [trKey('Photo et préparation'), trKey('Studio et décors'), trKey('Outils et IA'), trKey('Annonces et diffusion')] as const
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number]

function fail(file: string, why: string): never {
  throw new Error(`[guides] ${file}: ${why}`)
}

function validate(data: Record<string, unknown>, file: string, name: string, lang: Locale): GuideFrontmatter {
  for (const k of ['title', 'meta_title', 'slug', 'description', 'keyword', 'categorie', 'auteur', 'image', 'image_alt', 'image_legende'] as const) {
    if (typeof data[k] !== 'string' || !(data[k] as string).trim()) fail(file, `champ "${k}" manquant`)
  }
  const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(file, `date invalide "${date}"`)
  if (!Array.isArray(data.keywords_secondaires)) fail(file, 'keywords_secondaires doit être une liste')
  if (typeof data.temps_lecture !== 'number') fail(file, 'temps_lecture doit être un nombre de minutes')
  if (`${data.slug}.md` !== name) fail(file, `le fichier doit s'appeler ${data.slug}.md`)
  if (data.ref !== undefined && (typeof data.ref !== 'string' || !/^[a-z0-9-]+$/.test(data.ref))) fail(file, '"ref" doit être un identifiant en minuscules et tirets')
  if ((data.meta_title as string).length > 70) fail(file, `meta_title de ${(data.meta_title as string).length} caractères (70 maximum)`)
  if ((data.description as string).length > 165) fail(file, `description de ${(data.description as string).length} caractères (165 maximum)`)
  if (!GUIDE_CATEGORIES.includes(data.categorie as GuideCategory)) fail(file, `catégorie inconnue "${data.categorie}"`)
  if (!fs.existsSync(path.join(process.cwd(), 'public', data.image as string))) fail(file, `image introuvable : public${data.image}`)
  return { ...data, date, lang } as unknown as GuideFrontmatter
}

/** Today in France, as YYYY-MM-DD: a guide dated today is live from midnight, Paris time. */
function todayInFrance(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

let cache: GuideArticle[] | null = null

/** Every guide of every language, published or scheduled, newest first. Throws on any invalid file. */
export function getAllGuidesUnfiltered(): GuideArticle[] {
  if (cache) return cache
  const parsed = contentLocales().flatMap(lang => {
    const dir = guidesDir(lang)
    if (!fs.existsSync(dir)) return []
    return fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(name => {
      const file = lang === 'fr' ? name : `${lang}/${name}`
      const { data, content } = matter(fs.readFileSync(path.join(dir, name), 'utf-8'))
      if (content.includes('—')) fail(file, 'tiret cadratin (—) interdit : virgule, deux-points ou parenthèses')
      return { file, frontmatter: validate(data, file, name, lang), content }
    })
  })
  const seen = new Set<string>()
  for (const p of parsed) {
    const key = `${p.frontmatter.lang}:${p.frontmatter.ref ?? `slug:${p.frontmatter.slug}`}`
    if (seen.has(key)) fail(p.file, `deux guides ${p.frontmatter.lang} pour le même sujet ou le même slug (${key})`)
    seen.add(key)
  }
  // Links carry the language's prefix (/guides/…, /en/guides/…, /en/blog/…): each must name a guide
  // or an article of that language.
  const articles = getAllArticlesUnfiltered()
  const targets: LinkTargets = Object.fromEntries(routing.locales.flatMap(l => [
    [`${localizedPath('/guides', l)}/`, new Set(parsed.filter(p => p.frontmatter.lang === l).map(p => p.frontmatter.slug))],
    [`${localizedPath('/blog', l)}/`, new Set(articles.filter(a => a.frontmatter.lang === l).map(a => a.frontmatter.slug))],
  ]))
  const guides = parsed.map(({ file, frontmatter, content }) => {
    const { segments, faqItems } = parseArticleBody(content, file, targets, frontmatter.lang)
    return { frontmatter, segments, faqItems }
  })
  guides.sort((a, b) => (a.frontmatter.date < b.frontmatter.date ? 1 : a.frontmatter.date > b.frontmatter.date ? -1 : a.frontmatter.title.localeCompare(b.frontmatter.title)))
  return (cache = guides)
}

/** The guides of one language live today. */
export function getPublishedGuides(locale: Locale = 'fr'): GuideArticle[] {
  const today = todayInFrance()
  return getAllGuidesUnfiltered().filter(g => g.frontmatter.lang === locale && g.frontmatter.date <= today)
}

export function getPublishedGuide(slug: string, locale: Locale = 'fr'): GuideArticle | null {
  return getPublishedGuides(locale).find(g => g.frontmatter.slug === slug) ?? null
}

/** The page of a guide: /guides/<slug> in French, /<locale>/guides/<slug> otherwise. */
export function guidePath(guide: GuideArticle): string {
  return localizedPath(`/guides/${guide.frontmatter.slug}`, guide.frontmatter.lang)
}

/** The published versions of a guide's subject, by language (itself included). */
export function guideTranslations(guide: GuideArticle): Partial<Record<Locale, GuideArticle>> {
  const { ref, lang } = guide.frontmatter
  if (!ref) return { [lang]: guide }
  const today = todayInFrance()
  return Object.fromEntries(getAllGuidesUnfiltered().filter(g => g.frontmatter.ref === ref && g.frontmatter.date <= today).map(g => [g.frontmatter.lang, g]))
}

/** Up to `n` other published guides of the same language, the same category first. */
export function relatedGuides(guide: GuideArticle, n = 3): GuideArticle[] {
  const others = getPublishedGuides(guide.frontmatter.lang).filter(g => g.frontmatter.slug !== guide.frontmatter.slug)
  const same = others.filter(g => g.frontmatter.categorie === guide.frontmatter.categorie)
  return [...same, ...others.filter(g => g.frontmatter.categorie !== guide.frontmatter.categorie)].slice(0, n)
}

/** Links to guides not published yet are shown as plain text until their date. */
export function unpublishLinks(html: string, locale: Locale = 'fr'): string {
  const live = new Set(getPublishedGuides(locale).map(g => g.frontmatter.slug))
  const prefix = localizedPath('/guides', locale).replace(/\//g, '\\/')
  return html.replace(new RegExp(`<a href="${prefix}\\/([^"#?]+)"[^>]*>(.*?)<\\/a>`, 'g'), (whole, slug: string, text: string) => (live.has(slug) ? whole : text))
}
