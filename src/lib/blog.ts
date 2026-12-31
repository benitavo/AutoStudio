import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { CHECK_IMAGES } from '@/lib/check-images'
import type { RootContent, Paragraph, Blockquote, Heading, PhrasingContent } from 'mdast'
import { parseMarkdown, textContent, nodesToHtml, inlineToHtml, collectLinks, splitLeadingStrong, SITE_URL } from '@/lib/markdown'
import type { ContentSegment, FaqItem } from '@/lib/markdown'

import { routing, localizedPath, type Locale } from '@/i18n/routing-config'

export { SITE_URL }
export type { FaqItem }

// French articles sit in content/blog, the other languages in content/blog/<locale>. Each language
// has its own articles (own slug, written for its market); `ref` ties the versions of one subject
// together for hreflang and the language menu.
const BLOG_DIR = path.join(process.cwd(), 'content/blog')

/**
 * The languages whose articles and guides are read: all of them, except in the offline check
 * (scripts/check-content.ts), where CONTENT_LOCALES=en,es narrows it to the languages being written.
 */
export function contentLocales(): readonly Locale[] {
  const only = process.env.CONTENT_LOCALES?.split(',').map((l) => l.trim())
  return only ? routing.locales.filter((l) => only.includes(l)) : routing.locales
}
const blogDir = (locale: Locale) => (locale === 'fr' ? BLOG_DIR : path.join(BLOG_DIR, locale))

export interface BlogFrontmatter {
  title: string
  /** The title for search results and shared links, when `title` is too long for them (65 characters). */
  meta_title?: string
  description: string
  slug: string
  date: string
  updated: string
  author: string
  authorRole: string
  category: string
  tags: string[]
  targetKeyword: string
  secondaryKeywords: string[]
  readingTime: number
  featured: boolean
  image: string
  imageAlt: string
  /** Same value in every language version of a subject; absent on a subject written in one language. */
  ref?: string
  /** The language, from the folder the file is in. */
  lang: Locale
}

const REQUIRED_FIELDS: (keyof BlogFrontmatter)[] = [
  'title', 'description', 'slug', 'date', 'updated', 'author', 'authorRole',
  'category', 'tags', 'targetKeyword', 'secondaryKeywords', 'readingTime',
  'featured', 'image', 'imageAlt',
]

export type BlogSegment = ContentSegment

export interface BlogArticle {
  frontmatter: BlogFrontmatter
  segments: BlogSegment[]
  faqItems: FaqItem[]
}

/** js-yaml parses unquoted YYYY-MM-DD scalars as native Date objects, not strings — normalize back to ISO date strings. */
function toIsoDateString(value: unknown, field: string, file: string): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return value.slice(0, 10)
  throw new Error(`[blog] ${file}: "${field}" invalide`)
}

function validateFrontmatter(data: Record<string, unknown>, file: string, lang: Locale): BlogFrontmatter {
  for (const field of REQUIRED_FIELDS) {
    const value = data[field]
    const missing =
      value === undefined || value === null || value === '' ||
      (Array.isArray(value) && value.length === 0)
    if (missing) {
      throw new Error(`[blog] ${file}: champ de frontmatter manquant ou vide — "${field}"`)
    }
  }
  if (data.ref !== undefined && (typeof data.ref !== 'string' || !/^[a-z0-9-]+$/.test(data.ref))) {
    throw new Error(`[blog] ${file}: "ref" doit être un identifiant en minuscules et tirets`)
  }
  if (data.meta_title !== undefined && (typeof data.meta_title !== 'string' || !data.meta_title || data.meta_title.length > 65)) {
    throw new Error(`[blog] ${file}: "meta_title" doit être un texte de 65 caractères au plus`)
  }
  return {
    ...data,
    lang,
    date: toIsoDateString(data.date, 'date', file),
    updated: toIsoDateString(data.updated, 'updated', file),
  } as unknown as BlogFrontmatter
}

/** The words that open the field-note callout (a blockquote starting with them in bold), by language. */
export const CALLOUT_LABEL: Record<Locale, string> = {
  fr: 'Retour de terrain',
  en: 'From the field',
  es: 'Desde el terreno',
  pt: 'No terreno',
  it: 'Dal campo',
  de: 'Aus der Praxis',
}

/** The H2 that opens an article's questions (rendered as a FAQ, and as FAQPage data), by language. */
export const FAQ_HEADING: Record<Locale, string> = {
  fr: 'Questions fréquentes',
  en: 'Frequently asked questions',
  es: 'Preguntas frecuentes',
  pt: 'Perguntas frequentes',
  it: 'Domande frequenti',
  de: 'Häufige Fragen',
}

function isCalloutTerrain(node: RootContent, locale: Locale): node is Blockquote {
  if (node.type !== 'blockquote') return false
  const first = node.children[0]
  if (!first || first.type !== 'paragraph') return false
  const firstInline = first.children[0]
  return !!firstInline && firstInline.type === 'strong' && textContent(firstInline).trim() === CALLOUT_LABEL[locale]
}

function calloutBodyHtml(node: Blockquote): string {
  const paragraph = node.children[0] as Paragraph
  return inlineToHtml(splitLeadingStrong(paragraph).rest)
}

function isFaqHeading(node: RootContent, locale: Locale): node is Heading {
  return node.type === 'heading' && node.depth === 2 && textContent(node).trim().toLowerCase() === FAQ_HEADING[locale].toLowerCase()
}

function isCtaParagraph(node: RootContent): node is Paragraph {
  return (
    node.type === 'paragraph' &&
    node.children.length === 1 &&
    node.children[0].type === 'emphasis'
  )
}

/** « ![alt](/blog/video/x.webp "caption") » alone in its paragraph. */
function mediaOf(node: RootContent, file: string): Extract<BlogSegment, { type: 'media' }> | null {
  if (node.type !== 'paragraph' || node.children.length !== 1 || node.children[0].type !== 'image') return null
  const { url, alt, title } = node.children[0]
  if (!alt) throw new Error(`[content] ${file}: image sans texte alternatif (${url})`)
  for (const needed of url.endsWith('.mp4') ? [url, url.replace(/\.mp4$/, '.webp')] : [url]) {
    if (CHECK_IMAGES && !fs.existsSync(path.join(process.cwd(), 'public', needed))) throw new Error(`[content] ${file}: image introuvable public${needed}`)
  }
  return { type: 'media', src: url, alt, caption: title ?? '' }
}

function ctaBodyHtml(node: Paragraph): string {
  const emphasis = node.children[0] as { children: PhrasingContent[] }
  return inlineToHtml(emphasis.children)
}

function assertNoTopLevelH1(nodes: RootContent[], file: string) {
  for (const node of nodes) {
    if (node.type === 'heading' && node.depth === 1) {
      throw new Error(`[blog] ${file}: un "# " (H1) a été trouvé dans le corps de l'article — seul le frontmatter "title" doit produire un H1.`)
    }
  }
}

/** Internal links that must resolve: for each path prefix ("/blog/", "/guides/"), the known slugs. */
export type LinkTargets = Record<string, Set<string>>

function assertInternalLinksResolve(nodes: RootContent[], file: string, targets: LinkTargets) {
  const links: string[] = []
  for (const node of nodes) collectLinks(node, links)
  for (const url of links) {
    const prefix = Object.keys(targets).find(p => url.startsWith(p))
    if (!prefix) continue
    const slug = url.slice(prefix.length).replace(/[/#?].*$/, '')
    if (!targets[prefix].has(slug)) {
      throw new Error(`[content] ${file}: lien interne mort vers "${url}" (slug inconnu: "${slug}")`)
    }
  }
}

/**
 * Long-form Markdown → segments for <ArticleBody>: HTML runs, "Retour de terrain" callouts, the
 * "Questions fréquentes" block (also returned as FAQ items for the JSON-LD), pictures and films, and
 * the calls to action.
 * Shared by the blog and the guides (src/lib/guides.ts).
 */
export function parseArticleBody(body: string, file: string, targets: LinkTargets, locale: Locale = 'fr'): { segments: BlogSegment[]; faqItems: FaqItem[] } {
  const tree = parseMarkdown(body)
  const nodes = tree.children

  assertNoTopLevelH1(nodes, file)
  assertInternalLinksResolve(nodes, file, targets)

  const segments: BlogSegment[] = []
  const allFaqItems: FaqItem[] = []
  let buffer: RootContent[] = []

  const flush = () => {
    if (buffer.length > 0) {
      segments.push({ type: 'html', html: nodesToHtml(buffer) })
      buffer = []
    }
  }

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]

    if (node.type === 'thematicBreak') {
      // Thematic breaks in this corpus only precede the closing CTA — never rendered standalone.
      continue
    }

    if (isCalloutTerrain(node, locale)) {
      flush()
      segments.push({ type: 'callout', label: CALLOUT_LABEL[locale], html: calloutBodyHtml(node) })
      continue
    }

    if (isFaqHeading(node, locale)) {
      flush()
      let j = i + 1
      const items: FaqItem[] = []
      // Each Q/A pair is ONE paragraph — "**Question?**\nAnswer text" has no blank line
      // between them, so CommonMark merges them into a single paragraph node.
      while (j < nodes.length) {
        const pair = nodes[j]
        if (pair.type !== 'paragraph' || pair.children[0]?.type !== 'strong') break
        const { label, rest } = splitLeadingStrong(pair)
        items.push({
          question: label,
          answerHtml: inlineToHtml(rest),
          answerText: textContent({ type: 'paragraph', children: rest }).trim(),
        })
        j += 1
      }
      segments.push({ type: 'faq', items })
      allFaqItems.push(...items)
      i = j - 1
      continue
    }

    const media = mediaOf(node, file)
    if (media) {
      flush()
      segments.push(media)
      continue
    }

    // A paragraph all in italics is an invitation to try, in the course of the page or at its end.
    if (isCtaParagraph(node)) {
      flush()
      segments.push({ type: 'cta', html: ctaBodyHtml(node) })
      continue
    }

    buffer.push(node)
  }
  flush()

  return { segments, faqItems: allFaqItems }
}

let cache: BlogArticle[] | null = null

/** Every article of every language, newest first. Throws on any invalid file (the build fails). */
export function getAllArticlesUnfiltered(): BlogArticle[] {
  if (cache) return cache

  const parsed = contentLocales().flatMap((lang) => {
    const dir = blogDir(lang)
    if (!fs.existsSync(dir)) return []
    return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((name) => {
      const file = lang === 'fr' ? name : `${lang}/${name}`
      const raw = fs.readFileSync(path.join(dir, name), 'utf-8')
      const { data, content } = matter(raw)
      const frontmatter = validateFrontmatter(data, file, lang)
      if (`${frontmatter.slug}.md` !== name) throw new Error(`[blog] ${file}: le fichier doit s'appeler ${frontmatter.slug}.md`)
      return { file, frontmatter, content }
    })
  })

  // Links between articles carry the language's prefix (/blog/…, /en/blog/…): each must name an
  // article of that language.
  const targets: LinkTargets = Object.fromEntries(routing.locales.map((l) => [
    `${localizedPath('/blog', l)}/`,
    new Set(parsed.filter((p) => p.frontmatter.lang === l).map((p) => p.frontmatter.slug)),
  ]))
  const seen = new Set<string>()
  for (const p of parsed) {
    const key = `${p.frontmatter.lang}:${p.frontmatter.ref ?? `slug:${p.frontmatter.slug}`}`
    if (seen.has(key)) throw new Error(`[blog] ${p.file}: deux articles ${p.frontmatter.lang} pour le même sujet ou le même slug (${key})`)
    seen.add(key)
  }

  const articles = parsed.map(({ file, frontmatter, content }) => {
    const { segments, faqItems } = parseArticleBody(content, file, targets, frontmatter.lang)
    return { frontmatter, segments, faqItems }
  })

  articles.sort((a, b) => (a.frontmatter.date < b.frontmatter.date ? 1 : a.frontmatter.date > b.frontmatter.date ? -1 : a.frontmatter.title.localeCompare(b.frontmatter.title)))
  cache = articles
  return articles
}

/**
 * The articles of one language. Staggered publishing (hiding posts whose `date` is in the future)
 * is intentionally disabled: every article is shown regardless of date. To re-enable it, filter
 * here on `a.frontmatter.date <= new Date().toISOString().slice(0, 10)`.
 */
export function getAllArticles(locale: Locale = 'fr'): BlogArticle[] {
  return getAllArticlesUnfiltered().filter((a) => a.frontmatter.lang === locale)
}

export function getArticleBySlug(slug: string, locale: Locale = 'fr'): BlogArticle | null {
  return getAllArticles(locale).find((a) => a.frontmatter.slug === slug) ?? null
}

/** The page of an article: /blog/<slug> in French, /<locale>/blog/<slug> otherwise. */
export function articlePath(article: BlogArticle): string {
  return localizedPath(`/blog/${article.frontmatter.slug}`, article.frontmatter.lang)
}

/** The versions of an article's subject, by language (itself included). */
export function articleTranslations(article: BlogArticle): Partial<Record<Locale, BlogArticle>> {
  const { ref, lang } = article.frontmatter
  if (!ref) return { [lang]: article }
  return Object.fromEntries(getAllArticlesUnfiltered().filter((a) => a.frontmatter.ref === ref).map((a) => [a.frontmatter.lang, a]))
}

/**
 * Three other articles to read after one, for « À lire aussi » (blog and guides): the next two of
 * its category, going round from its own place, then the next one of another category. Going round,
 * rather than taking the newest, is what gives every article links, alone in its category or not.
 */
export function relatedArticles<T>(all: T[], current: T, categoryOf: (a: T) => string, n = 3): T[] {
  const at = all.indexOf(current)
  const others = [...all.slice(at + 1), ...all.slice(0, at)]
  const same = others.filter((a) => categoryOf(a) === categoryOf(current))
  const rest = others.filter((a) => categoryOf(a) !== categoryOf(current))
  return [...same.slice(0, n - 1), ...rest, ...same.slice(n - 1)].slice(0, n)
}
