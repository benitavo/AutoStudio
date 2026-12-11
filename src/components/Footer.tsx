'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Link, usePathname } from '@/i18n/routing'
import { isStudioPath } from '@/lib/studio-paths'
import RouteLink from 'next/link'
import { useConsent } from '@/components/consent/ConsentProvider'
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics/client'
import { Logo } from '@/components/Logo'
import { LanguageSelect } from '@/components/LanguageSelect'
import { useTr } from '@/i18n/tr'

export function Footer() {
  const t = useTranslations('footer')
  const tr = useTr()
  const { openBanner } = useConsent()
  // On the 3D studio home page the footer continues the dark scene, and its call to action is
  // already the scene's last chapter.
  const dark = isStudioPath(usePathname())
  // The articles, guides and presentation pages are written in French only.
  const showGuides = useLocale() === 'fr'
  const k = (light: string, onDark: string) => (dark ? onDark : light)

  return (
    <footer className={k('bg-offwhite border-t border-charcoal/[0.06]', 'relative z-10 border-t border-[#2A2D31] bg-[#0C0D0F] text-[#ECE8E1]')}>
      {/* CTA band */}
      {!dark && <div className="border-b border-charcoal/[0.06]">
        <div className="page-container py-12 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <p className="text-lg font-display font-semibold text-charcoal">
              {t('ctaTitle')}
            </p>
            <p className="text-sm text-charcoal/50 mt-1">
              {t('ctaBody')}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/contact"
              className="px-5 py-2.5 rounded-xl border border-charcoal/[0.12] text-sm font-medium text-charcoal/70 hover:text-charcoal hover:bg-charcoal/[0.05] transition-all">
              {t('ctaSecondary')}
            </Link>
            <RouteLink href="/signup"
              onClick={() => trackEvent(ANALYTICS_EVENTS.CTA_CLICKED, { ctaId: 'footer', label: t('ctaButton'), location: 'footer' })}
              className="px-5 py-2.5 rounded-xl bg-accent-500 hover:bg-accent-600 text-sm font-semibold text-white shadow-accent-sm hover:shadow-accent-md transition-all">
              {t('ctaButton')} →
            </RouteLink>
          </div>
        </div>
      </div>}

      {/* Main footer */}
      <div className="page-container py-12">
        <div className="flex flex-col md:flex-row gap-12 md:gap-8 justify-between">
          {/* Brand */}
          <div className="shrink-0">
            <Link href="/" className="inline-flex mb-4">
              <Logo tone={dark ? 'light' : 'dark'} className="h-5" />
            </Link>
            <p className={k('text-xs text-charcoal/40 leading-relaxed max-w-[200px]', 'text-xs text-[#9A968E] leading-relaxed max-w-[200px]')}>
              {t('tagline')}
            </p>
            <LanguageSelect dark={dark} className="mt-3 -ml-2" />
          </div>

          {/* Links */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div>
              <h4 className={k('text-xs font-semibold uppercase tracking-widest text-charcoal/30 mb-4', 'text-xs font-semibold uppercase tracking-widest text-[#9A968E] mb-4')}>{tr('Produit')}</h4>
              <ul className="flex flex-col">
                {showGuides && <li><Link href="/features" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Fonctionnalités')}</Link></li>}
                <li><Link href="/#tarifs" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Tarifs')}</Link></li>
                {showGuides && <li><Link href="/guide" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Guide utilisateur')}</Link></li>}
                {showGuides && <li><Link href="/guides" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Guides photo')}</Link></li>}
              </ul>
            </div>
            <div>
              <h4 className={k('text-xs font-semibold uppercase tracking-widest text-charcoal/30 mb-4', 'text-xs font-semibold uppercase tracking-widest text-[#9A968E] mb-4')}>{tr('Entreprise')}</h4>
              <ul className="flex flex-col">
                {showGuides && <li><Link href="/about" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('À propos')}</Link></li>}
                {showGuides && <li><Link href="/blog" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Blog')}</Link></li>}
                <li><Link href="/contact" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Contact')}</Link></li>
              </ul>
            </div>
            <div>
              <h4 className={k('text-xs font-semibold uppercase tracking-widest text-charcoal/30 mb-4', 'text-xs font-semibold uppercase tracking-widest text-[#9A968E] mb-4')}>{tr('Légal')}</h4>
              <ul className="flex flex-col">
                <li><Link href="/legal/terms" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Conditions générales')}</Link></li>
                <li><Link href="/legal/privacy" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Confidentialité')}</Link></li>
                <li><Link href="/legal/cookies" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Cookies')}</Link></li>
                <li><Link href="/legal/mentions" className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors')}>{tr('Mentions légales')}</Link></li>
                <li>
                  <button onClick={openBanner} className={k('inline-block py-1.5 text-sm text-charcoal/50 hover:text-charcoal/90 transition-colors text-left', 'inline-block py-1.5 text-sm text-[#CFCAC1] hover:text-[#F2A93B] transition-colors text-left')}>
                    {tr('Gérer les cookies')}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className={k('border-t border-charcoal/[0.06]', 'border-t border-[#2A2D31]')}>
        <div className="page-container pt-5 pb-24 lg:pb-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className={k('text-xs text-charcoal/30', 'text-xs text-[#9A968E]')}>
            © {new Date().getFullYear()} AutoStudio. {t('copyright')}
          </p>
          <p className={k('text-xs text-charcoal/20', 'text-xs text-[#9A968E]')}>
            {!dark && '🇫🇷 '}{t('builtInEurope')}
          </p>
        </div>
      </div>
    </footer>
  )
}
