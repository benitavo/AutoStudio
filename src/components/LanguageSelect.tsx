'use client'

import { Globe } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'
import { LOCALE_NAMES, TRANSLATED_PATHS, TRANSLATED_SECTIONS, isEditionPath, localizedPath, routing, splitLocale, type Locale } from '@/i18n/routing'
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/detect'

// The language menu: a native list, so it works the same on a phone. A full page load follows the
// choice, so the server-rendered texts and <html lang> change with it.
export function LanguageSelect({ dark, className }: { dark?: boolean; className?: string }) {
  const tr = useTr()

  const choose = (next: Locale) => {
    if (next === tr.locale) return
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`
    const { pathname, search, hash } = window.location
    const path = splitLocale(pathname)[1]
    if (/^\/(app|signin|signup|forgot-password|reset-password|verify|check-email|auth)(\/|$)/.test(pathname)) return window.location.reload()
    // A page of the German edition keeps its path, and its anchor, between French and German.
    if (isEditionPath(path, next) || (next === 'fr' && isEditionPath(path, tr.locale))) return window.location.assign(`${localizedPath(path, next)}${search}${hash}`)
    // An article or a guide names its own translations (hreflang links in the head): go there, on
    // this host (the links name the production domain, a preview or a local server is another).
    const translation = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${next}"]`)?.href
    if (translation) return window.location.assign(new URL(translation).pathname)
    if (TRANSLATED_PATHS.includes(path)) return window.location.assign(`${localizedPath(path, next)}${search}${hash}`)
    // An article not written in that language: the section's index in it.
    const section = TRANSLATED_SECTIONS.find(s => path === s || path.startsWith(`${s}/`))
    window.location.assign(section ? localizedPath(section, next) : localizedPath(next === 'fr' ? path : '/', next))
  }

  return (
    <label className={cn('relative inline-flex items-center min-h-11 rounded-img transition-colors focus-within:ring-2 focus-within:ring-as-action', dark ? 'text-as-cream/70 hover:text-as-cream' : 'text-as-muted hover:text-as-ink', className)}>
      <Globe className="pointer-events-none absolute left-2 w-4 h-4" strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{tr('Langue')}</span>
      {/* text-base on phones: under 16 px, iOS zooms the page when the list opens. */}
      <select value={tr.locale} onChange={e => choose(e.target.value as Locale)} data-language
        className="appearance-none cursor-pointer bg-transparent min-h-11 pl-8 pr-2 text-base sm:text-sm focus:outline-none">
        {routing.locales.map(l => <option key={l} value={l} lang={l} className="text-as-ink">{LOCALE_NAMES[l]}</option>)}
      </select>
    </label>
  )
}
