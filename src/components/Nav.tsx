'use client'

import { useState, useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'
import { Menu, X, LayoutDashboard } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Link, usePathname } from '@/i18n/routing'
import { isStudioPath } from '@/lib/studio-paths'
import RouteLink from 'next/link'
import { PromoBanner } from './PromoBanner'
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics/client'
import { Logo } from '@/components/Logo'
import { LanguageSelect } from '@/components/LanguageSelect'
import { useTr } from '@/i18n/tr'

export function Nav() {
  const tr = useTr()
  const { data: session, status } = useSession()
  const isAuthenticated = status === 'authenticated' && !!session?.user
  const [scrolled, setScrolled]     = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const headerRef  = useRef<HTMLElement>(null)
  // The home page is the 3D studio scene, with its own header (_studio/StudioLanding.tsx); the
  // guides continue its dark look with the same band (_studio/StudioBar.tsx).
  const onStudioHome = isStudioPath(usePathname())
  const mobileOpenRef = useRef(mobileOpen)
  mobileOpenRef.current = mobileOpen

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Publishes the header's real rendered height as a CSS variable so any page can reserve
  // exactly that much space with `padding-top: var(--nav-height)` — no more guessing a
  // pixel value per breakpoint that drifts out of sync the next time the header's own
  // size changes (responsive logo, scroll-state padding, font load, browser zoom, ...).
  // Skipped while the mobile dropdown is open: it's a sibling that grows the header's own
  // box, not part of the "always-visible bar" height content below it should clear.
  useEffect(() => {
    const el = headerRef.current
    if (!el) return

    const publish = () => {
      if (mobileOpenRef.current) return
      document.documentElement.style.setProperty('--nav-height', `${el.getBoundingClientRect().height}px`)
    }

    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(el)
    window.addEventListener('resize', publish)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', publish)
    }
  }, [])

  // Mobile menu toggling changes the header's own height (dropdown is a sibling inside
  // it) — re-publish right when it closes back to the "bar only" height.
  useEffect(() => {
    if (mobileOpen || !headerRef.current) return
    document.documentElement.style.setProperty('--nav-height', `${headerRef.current.getBoundingClientRect().height}px`)
  }, [mobileOpen])

  if (onStudioHome) return null

  // The articles and guides are written in French only.
  const links = [
    { label: tr('Le studio'), href: '/#studio' },
    { label: tr('Tarifs'), href: '/#tarifs' },
    ...(tr.locale === 'fr' ? [
      { label: 'Fonctionnalités', href: '/features' },
      { label: 'Guide', href: '/guide' },
      { label: 'Blog', href: '/blog' },
      { label: 'À propos', href: '/about' },
    ] : []),
  ]

  return (
    <header ref={headerRef} className={cn(
      // Fully opaque — no backdrop-blur, no partial transparency. A fixed header re-blurring
      // or showing through content scrolling underneath it is both a real perf cost on
      // mobile Safari and a correctness risk (content must never show through the header).
      'fixed top-0 left-0 right-0 z-[100] transition-all duration-300 bg-offwhite border-b border-charcoal/[0.08]',
      scrolled ? 'shadow-sm py-2' : 'py-3'
    )}>
      {/* Rendered inside the same fixed header that publishes --nav-height (see the
          ResizeObserver effect above) — its height is automatically included in that
          measurement, so every page that pads for --nav-height (the Hero, etc.) adjusts with
          zero extra plumbing when the banner appears or disappears. */}
      <PromoBanner ctaHref="/pricing" />
      <nav className="page-container flex items-center justify-between gap-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <Logo className="h-4 sm:h-5 lg:h-6" />
        </Link>

        {/* Desktop links */}
        <ul className="hidden lg:flex items-center gap-1">
          {links.map(item => (
            <li key={item.href}>
              <Link href={item.href}
                className="px-3 py-2 text-sm font-medium text-charcoal/60 hover:text-charcoal rounded-lg hover:bg-charcoal/[0.06] transition-all">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Actions */}
        <div className="hidden lg:flex items-center gap-3">
          <LanguageSelect />
          {isAuthenticated ? (
            <RouteLink href="/app"
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-accent-500 hover:bg-accent-600 rounded-xl shadow-accent-sm transition-all">
              <LayoutDashboard className="w-4 h-4" strokeWidth={2} />{tr('Mon espace')}</RouteLink>
          ) : (
            <>
            <RouteLink href="/signin" className="px-3 py-2 text-sm font-medium text-charcoal/60 hover:text-charcoal rounded-lg hover:bg-charcoal/[0.06] transition-all">{tr('Se connecter')}</RouteLink>
            <RouteLink href="/signup"
              onClick={() => trackEvent(ANALYTICS_EVENTS.CTA_CLICKED, { ctaId: 'nav_desktop', label: 'Essai gratuit', location: 'nav' })}
              className="px-4 py-2 text-sm font-semibold text-white bg-accent-500 hover:bg-accent-600 rounded-xl shadow-accent-sm transition-all">{tr('Essai gratuit')}</RouteLink>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="lg:hidden p-3 -mr-3 rounded-lg text-charcoal/60 hover:text-charcoal hover:bg-charcoal/[0.06]"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={tr('Menu')}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="lg:hidden bg-offwhite border-t border-charcoal/[0.08]">
          <div className="page-container py-6 flex flex-col gap-2">
            {links.map(item => (
              <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                className="block px-4 py-3 rounded-xl text-sm font-medium text-charcoal/60 hover:text-charcoal hover:bg-charcoal/[0.06]">
                {item.label}
              </Link>
            ))}
            <LanguageSelect className="px-2" />
            <div className="mt-4 pt-4 border-t border-charcoal/[0.08] flex flex-col gap-3">
              {isAuthenticated ? (
                <RouteLink href="/app" onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl bg-accent-500 text-sm font-semibold text-white">
                  <LayoutDashboard className="w-4 h-4" strokeWidth={2} />{tr('Mon espace')}</RouteLink>
              ) : (
                <>
                <RouteLink href="/signin" onClick={() => setMobileOpen(false)} className="text-center py-3 rounded-xl border border-charcoal/15 text-sm font-semibold text-charcoal">{tr('Se connecter')}</RouteLink>
                <RouteLink href="/signup"
                  onClick={() => { setMobileOpen(false); trackEvent(ANALYTICS_EVENTS.CTA_CLICKED, { ctaId: 'nav_mobile', label: 'Essai gratuit', location: 'nav' }) }}
                  className="text-center py-3 rounded-xl bg-accent-500 text-sm font-semibold text-white">{tr('Essai gratuit')}</RouteLink>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
