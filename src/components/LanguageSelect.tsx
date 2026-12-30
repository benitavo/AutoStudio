'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Globe } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'
import { LOCALE_NAMES, TRANSLATED_PATHS, TRANSLATED_SECTIONS, isEditionPath, localizedPath, routing, splitLocale, type Locale } from '@/i18n/routing'
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/detect'

// Room the open list needs, in px: under that, it opens upwards (footer, foot of the app's sidebar)
// or from the button's right edge.
const LIST_HEIGHT = 300
const LIST_WIDTH = 208

// The language menu, drawn in the site's own colours (a native list opened in the system's grey).
// Keyboard: arrows, Home, End, a first letter, Escape. A full page load follows the choice, so the
// server-rendered texts and <html lang> change with it. `compact`: the button shows "FR" only.
export function LanguageSelect({ dark, compact, className }: { dark?: boolean; compact?: boolean; className?: string }) {
  const tr = useTr()
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState({ up: false, right: false })
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const listId = useId()

  const items = () => Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])

  // Opening puts the focus on the current language; a press anywhere else closes the list.
  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
    const onPress = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onPress)
    return () => document.removeEventListener('pointerdown', onPress)
  }, [open])

  const show = () => {
    const box = button.current!.getBoundingClientRect()
    setPlace({
      up: window.innerHeight - box.bottom < LIST_HEIGHT && box.top > LIST_HEIGHT,
      right: box.left + LIST_WIDTH > document.documentElement.clientWidth - 12,
    })
    setOpen(true)
  }
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }) }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show() }
      return
    }
    // Stopped here: the phone menu around this list also closes on Escape.
    if (e.key === 'Escape') { e.stopPropagation(); close(); return }
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    const typed = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey ? e.key.toLowerCase() : ''
    const next = e.key === 'ArrowDown' ? all[(at + 1) % all.length]
      : e.key === 'ArrowUp' ? all[(at <= 0 ? all.length : at) - 1]
      : e.key === 'Home' ? all[0]
      : e.key === 'End' ? all[all.length - 1]
      : typed.trim() ? [...all.slice(at + 1), ...all.slice(0, at + 1)].find(el => el.dataset.name?.toLowerCase().startsWith(typed))
      : undefined
    if (next) { e.preventDefault(); next.focus() }
  }

  const choose = (next: Locale) => {
    close()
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
    <div
      ref={root}
      onKeyDown={onKeyDown}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
      className={cn('relative w-fit', dark && 'on-ink', className)}
    >
      <button
        ref={button}
        type="button"
        data-language
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? close() : show())}
        className={cn(
          'inline-flex min-h-11 items-center gap-2 rounded-card border px-3 text-sm font-medium transition-colors',
          dark
            ? 'border-as-cream/20 text-as-cream/80 hover:border-as-cream/40 hover:text-as-cream'
            : 'border-as-line text-as-muted hover:border-as-ink/30 hover:text-as-ink',
          open && (dark ? 'border-as-cream/40 bg-as-cream/10 text-as-cream' : 'border-as-ink/30 bg-as-ink/[0.05] text-as-ink'),
        )}
      >
        <Globe className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="sr-only">{tr('Langue')}</span>
        {compact && <span aria-hidden className="uppercase">{tr.locale}</span>}
        <span className={compact ? 'sr-only' : undefined}>{LOCALE_NAMES[tr.locale]}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div
          id={listId}
          role="menu"
          aria-label={tr('Langue')}
          style={{ width: LIST_WIDTH }}
          className={cn(
            'absolute z-50 rounded-card border p-1.5 animate-in fade-in-0 duration-150',
            place.up ? 'bottom-full mb-2 slide-in-from-bottom-1' : 'top-full mt-2 slide-in-from-top-1',
            place.right ? 'right-0' : 'left-0',
            dark
              ? 'border-as-cream/15 bg-as-ink text-as-cream shadow-[0_16px_40px_rgba(0,0,0,0.55)]'
              : 'border-as-line bg-as-surface text-as-ink shadow-[0_16px_40px_rgba(21,23,26,0.14)]',
          )}
        >
          {routing.locales.map(l => {
            const current = l === tr.locale
            return (
              <button
                key={l}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                tabIndex={-1}
                lang={l}
                data-name={LOCALE_NAMES[l]}
                onClick={() => choose(l)}
                className={cn(
                  'flex min-h-11 w-full items-center gap-3 rounded-img px-3 text-left text-[0.9375rem] transition-colors',
                  current ? 'font-semibold' : 'font-medium',
                  dark
                    ? cn('hover:bg-as-cream/10 focus:bg-as-cream/10', !current && 'text-as-cream/80 hover:text-as-cream')
                    : cn('hover:bg-as-ink/[0.05] focus:bg-as-ink/[0.05]', !current && 'text-as-muted hover:text-as-ink'),
                )}
              >
                <span aria-hidden className={cn('w-6 text-xs font-semibold uppercase', dark ? 'text-as-cream/60' : 'text-as-muted')}>{l}</span>
                <span className="flex-1">{LOCALE_NAMES[l]}</span>
                {current && <Check className={cn('h-4 w-4 shrink-0', dark ? 'text-as-action' : 'text-as-amber')} strokeWidth={2.5} aria-hidden />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
