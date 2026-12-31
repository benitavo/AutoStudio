'use client'

import RouteLink from 'next/link'
import { Link } from '@/i18n/routing'
import { useConsent } from '@/components/consent/ConsentProvider'
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics/client'
import { Logo } from '@/components/Logo'
import { LanguageSelect } from '@/components/LanguageSelect'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { isEditionPath } from '@/i18n/routing-config'

// The ink footer of Florelis' chart: the brand and the trial button, then four columns of links
// to pages that exist. Column titles are h2 for the outline, in the headings' condensed lettering.
// Pages written in French only (`frOnly`) are listed on the French site only, and on the German one,
// which has them all (isEditionPath); the legal pages and the contact form stay listed everywhere, in
// French outside German.
const COLUMNS = [
  {
    title: trKey('Produit'),
    links: [
      { href: '/#exemples', label: trKey('Exemples') },
      { href: '/features', label: trKey('Fonctionnalités'), frOnly: true },
      { href: '/pricing', label: trKey('Tarifs') },
      { href: '/guide', label: trKey("Guide d'utilisation"), frOnly: true },
      { href: '/changelog', label: trKey('Nouveautés'), frOnly: true },
    ],
  },
  {
    title: trKey('Ressources'),
    links: [
      { href: '/guides', label: trKey('Guides photo') },
      { href: '/blog', label: trKey('Blog') },
      { href: '/help', label: trKey('Aide'), frOnly: true },
      { href: '/book-a-demo', label: trKey('Réserver une démo'), frOnly: true },
    ],
  },
  {
    title: trKey('Société'),
    links: [
      { href: '/about', label: trKey('À propos'), frOnly: true },
      { href: '/contact', label: trKey('Contact') },
    ],
  },
  {
    title: trKey('Légal'),
    links: [
      { href: '/legal/terms', label: trKey('Conditions générales') },
      { href: '/legal/privacy', label: trKey('Confidentialité') },
      { href: '/legal/cookies', label: trKey('Cookies') },
      { href: '/legal/mentions', label: trKey('Mentions légales') },
      { href: '/legal/dpa', label: trKey('Sous-traitance (DPA)') },
      { href: '/legal/sla', label: trKey('Engagement de service') },
    ],
  },
] as const satisfies readonly { title: string; links: readonly { href: string; label: string; frOnly?: boolean }[] }[]

// Cream at 70 % on ink: 8.1:1.
const LINK = 'relative inline-block py-1.5 text-sm text-as-cream/70 transition-colors hover:text-as-cream'

export function SiteFooter() {
  const tr = useTr()
  const { openBanner } = useConsent()
  const columns = COLUMNS
    .map(col => ({ ...col, links: col.links.filter(l => tr.locale === 'fr' || !('frOnly' in l) || isEditionPath(l.href, tr.locale)) }))
    .filter(col => col.links.length > 0)

  return (
    <footer id="site-footer" className="on-ink bg-as-ink text-as-cream">
      <div className="page-container grid gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:gap-8">
        <div>
          <Link href="/" aria-label={tr('VirtuAuto, accueil')} className="inline-flex rounded-img">
            <Logo tone="light" className="h-10" />
          </Link>
          <p className="mt-4 max-w-[260px] text-sm leading-relaxed text-as-cream/70">
            {tr('Des photos de showroom pour tout votre stock, à partir des photos prises sur votre parc.')}
          </p>
          <RouteLink
            href="/signup"
            onClick={() => trackEvent(ANALYTICS_EVENTS.CTA_CLICKED, { ctaId: 'footer', label: 'Essayer gratuitement', location: 'footer' })}
            className="btn btn-primary mt-6"
          >
            {tr('Essayer gratuitement')}
          </RouteLink>
          <LanguageSelect dark className="mt-4" />
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
          {columns.map(col => (
            <div key={col.title}>
              <h2 className="font-display text-xl font-extrabold text-as-cream">{tr(col.title)}</h2>
              <ul className="mt-3 flex flex-col">
                {col.links.map(l => (
                  <li key={l.href}><Link href={l.href} className={LINK}>{tr(l.label)}</Link></li>
                ))}
                {col.title === 'Légal' && (
                  <li>
                    <button type="button" onClick={openBanner} className={`${LINK} text-left`}>{tr('Gérer les cookies')}</button>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-as-cream/10">
        <div className="page-container flex flex-col gap-2 py-5 text-xs text-as-cream/70 sm:flex-row sm:items-center sm:justify-between">
          <p>{tr('© {0} VirtuAuto. Tous droits réservés.', [new Date().getFullYear()])}</p>
          <p>{tr('Vos photos ne servent jamais à entraîner une IA.')}</p>
        </div>
      </div>
    </footer>
  )
}
