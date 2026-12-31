'use client'

import { useEffect, useState } from 'react'
import RouteLink from 'next/link'
import { useSession } from 'next-auth/react'
import { Menu, X } from 'lucide-react'
import { Link, usePathname } from '@/i18n/routing'
import { cn } from '@/lib/utils'
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics/client'
import { PromoBanner } from '@/components/PromoBanner'
import { Logo } from '@/components/Logo'
import { LanguageSelect } from '@/components/LanguageSelect'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { isEditionPath } from '@/i18n/routing-config'

// The one header of every public page, on the cream paper (Florelis' chart): sticky (it takes its
// own room in the flow, so no page has to guess its height), opaque, with the trial button always
// in reach. The home page, the pricing, the guides and the blog exist in every language; the other
// pages are written in French only, so their links show on the French site only (`frOnly`), and on
// the German one, which has them all (isEditionPath).
export const NAV_LINKS = [
  { href: '/#exemples', label: trKey('Exemples') },
  { href: '/features', label: trKey('Fonctionnalités'), frOnly: true },
  { href: '/pricing', label: trKey('Tarifs') },
  { href: '/guides', label: trKey('Guides photo') },
  { href: '/#faq', label: trKey('FAQ') },
  { href: '/book-a-demo', label: trKey('Démo'), frOnly: true },
] as const

const LINK = 'rounded-img whitespace-nowrap px-2 py-2 xl:px-3 text-[0.9375rem] font-medium transition-colors'

export function SiteHeader() {
  const tr = useTr()
  const { data: session, status } = useSession()
  const signedIn = status === 'authenticated' && !!session?.user
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  // The home is a dark room (30/12/2026): its header is part of it, and as
  // wide as its first section, so the logo stands above the title. Every other page keeps the paper.
  const dark = pathname === '/'
  const hover = dark ? 'hover:bg-as-cream/10 hover:text-as-cream' : 'hover:bg-as-ink/[0.05] hover:text-as-ink'
  const outline = dark ? 'btn-ghost-light' : 'btn-secondary'

  // The menu closes on navigation and with Escape.
  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    // The cookie banner steps aside meanwhile (globals.css).
    const page = document.documentElement
    page.setAttribute('data-menu-open', '')
    return () => {
      window.removeEventListener('keydown', onKey)
      page.removeAttribute('data-menu-open')
    }
  }, [open])

  const isActive = (href: string) => !href.includes('#') && (pathname === href || pathname.startsWith(`${href}/`))
  const trial = (ctaId: string) => () => trackEvent(ANALYTICS_EVENTS.CTA_CLICKED, { ctaId, label: 'Essai gratuit', location: 'nav' })
  const links = NAV_LINKS.filter(item => tr.locale === 'fr' || !('frOnly' in item) || isEditionPath(item.href, tr.locale))

  return (
    <header className={cn('sticky top-0 z-50 border-b', dark ? 'on-ink border-as-cream/10 bg-as-night text-as-cream' : 'border-as-line bg-as-cream')}>
      <PromoBanner ctaHref="/pricing" />
      <div className={cn('page-container flex h-16 items-center justify-between gap-2 sm:gap-6 lg:gap-3 xl:gap-6', dark && 'lg:max-w-[120rem]')}>
        <Link href="/" aria-label={tr('VirtuAuto, accueil')} className="shrink-0">
          <Logo tone={dark ? 'light' : 'dark'} className="h-8 sm:h-10" />
        </Link>

        <nav aria-label={tr('Navigation principale')} className="hidden lg:block">
          <ul className="flex items-center xl:gap-1">
            {links.map(item => (
              // Six links and the buttons don't fit between lg and xl: the demo and the FAQ are left out.
              <li key={item.href} className={item.href === '/book-a-demo' || item.href === '/#faq' ? 'hidden xl:block' : undefined}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className={cn(LINK, hover, dark ? 'text-as-cream/75' : isActive(item.href) ? 'text-as-ink underline decoration-as-action decoration-2 underline-offset-[6px]' : 'text-as-muted')}
                >
                  {tr(item.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <LanguageSelect dark={dark} compact />
          {signedIn ? (
            <RouteLink href="/app" className={cn('btn', dark ? 'btn-ghost-light' : 'btn-dark')}>{tr('Mon espace')}</RouteLink>
          ) : (
            <>
              <RouteLink href="/signin" className={cn('btn', outline)}>
                {tr('Se connecter')}
              </RouteLink>
              <RouteLink href="/signup" onClick={trial('nav_desktop')} className="btn btn-primary">
                {tr('Essai gratuit')}
              </RouteLink>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          {!signedIn && (
            <RouteLink href="/signup" onClick={trial('nav_mobile_bar')} className="btn btn-primary min-h-11 px-3 py-2 text-sm sm:px-3.5">
              {tr('Essai gratuit')}
            </RouteLink>
          )}
          <button
            type="button"
            className={cn('-mr-2 flex h-11 w-11 items-center justify-center rounded-card', hover)}
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? tr('Fermer le menu') : tr('Ouvrir le menu')}
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className={cn('border-t lg:hidden', dark ? 'border-as-cream/10' : 'border-as-line')}>
          <nav aria-label={tr('Navigation principale')} className="page-container flex flex-col py-3">
            {links.map(item => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn('rounded-card px-2 py-3 text-base font-medium', hover)}
              >
                {tr(item.label)}
              </Link>
            ))}
            <LanguageSelect dark={dark} className="mt-1 self-start" />
            <div className={cn('mt-3 flex flex-col gap-2 border-t pt-4', dark ? 'border-as-cream/10' : 'border-as-line')}>
              {signedIn ? (
                <RouteLink href="/app" className={cn('btn w-full', dark ? 'btn-ghost-light' : 'btn-dark')}>{tr('Mon espace')}</RouteLink>
              ) : (
                <>
                  <RouteLink href="/signup" onClick={trial('nav_mobile')} className="btn btn-primary w-full">{tr('Essai gratuit')}</RouteLink>
                  <RouteLink href="/signin" className={cn('btn w-full', outline)}>{tr('Se connecter')}</RouteLink>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}
