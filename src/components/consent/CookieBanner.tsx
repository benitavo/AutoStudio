'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useConsent } from './ConsentProvider'
import { useTr } from '@/i18n/tr'
import { writtenPath } from '@/i18n/routing-config'

// CNIL requires "refuse" to be exactly as easy and visually prominent as "accept" — no
// dark pattern where accept is a bold brand-colored button and refuse is a faint link.
// Both share this one class, so they cannot drift apart. « Personnaliser » is a third choice of the
// same height: outlined from sm, underlined text on a phone, where it is all there is room for.
const PRIMARY_BUTTON = 'min-h-11 px-1.5 py-1 rounded-card bg-as-ink text-as-cream text-[13px] font-semibold leading-tight hover:bg-[#2A2D32] transition-colors text-center sm:px-5 sm:py-3 sm:text-sm'
const OUTLINE_BUTTON = 'min-h-11 px-5 py-3 rounded-card border border-as-ink/20 text-as-ink text-sm font-semibold hover:bg-as-ink/[0.06] transition-colors text-center'
const CUSTOMISE_BUTTON = 'order-last min-h-11 px-1 text-[13px] font-semibold text-as-ink underline underline-offset-2 transition-colors sm:order-none sm:rounded-card sm:border sm:border-as-ink/20 sm:px-5 sm:py-3 sm:text-sm sm:no-underline sm:hover:bg-as-ink/[0.06]'

function CategoryToggle({ title, description, checked, onToggle }: {
  title: string
  description: string
  checked: boolean
  onToggle: () => void
}) {
  const tr = useTr()
  return (
    <div className="flex items-center justify-between gap-4 p-3.5 rounded-card bg-as-cream border border-as-line">
      <div>
        <p className="text-sm font-semibold text-as-ink">{title}</p>
        <p className="text-xs text-as-muted mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={tr('Autoriser : {0}', [title])}
        onClick={onToggle}
        className={cn(
          'hit-area shrink-0 w-11 h-6 rounded-full transition-colors relative',
          checked ? 'bg-as-ink' : 'bg-as-muted/70',
        )}
      >
        <span className={cn(
          'absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0.5',
        )} />
      </button>
    </div>
  )
}

export function CookieBanner() {
  const tr = useTr()
  const { status, bannerOpen, categories, acceptAll, rejectAll, savePreferences } = useConsent()
  const pathname = usePathname()
  const [showDetails, setShowDetails] = useState(false)
  const [draftMarketing, setDraftMarketing] = useState(categories.marketing)
  const [draftAnalytics, setDraftAnalytics] = useState(categories.analytics)

  useEffect(() => {
    if (bannerOpen) {
      setShowDetails(false)
      setDraftMarketing(categories.marketing)
      setDraftAnalytics(categories.analytics)
    }
    // Only re-sync when the banner transitions open — not on every `categories` change,
    // otherwise the in-progress draft toggle would get overwritten while the panel is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bannerOpen])

  // Rendered while consent is still 'unknown' (server HTML and first client render) so a first
  // visitor sees it at first paint; data-pending lets the CSS rule fed by ConsentEarlyMark hide
  // it for visitors who already answered, until ConsentProvider closes it after hydration.
  if (status === 'decided' && !bannerOpen) return null
  // A dealer's page for its buyers: nothing is measured there without an answer already given, and
  // our question would cover the button that calls the dealer.
  if (pathname?.startsWith('/v/')) return null

  return (
    <div
      data-cookie-banner=""
      data-pending={status === 'unknown' ? '' : undefined}
      role="dialog"
      aria-modal="false"
      aria-label={tr('Préférences de cookies')}
      className="fixed inset-x-0 bottom-0 z-[100] px-2 pb-2 sm:px-6 sm:pb-6"
    >
      <div className="mx-auto max-h-[calc(100dvh-1rem)] max-w-3xl overflow-y-auto rounded-card border border-as-line bg-as-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-card-hover sm:p-6 sm:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {!showDetails ? (
          <>
            {/* On a phone the banner covered the page's main button (360 × 640, 2026-12-30): this
                short version keeps what consent needs (purposes, PostHog, Meta and the transfer to
                Meta, a link to the full policy) in about 130 px; the categories are spelled out
                under « Personnaliser » and in the cookie policy. */}
            <p className="sm:hidden mb-2 text-[13px] leading-snug text-as-muted">{tr('Avec votre accord : mesure d’audience (PostHog) et publicité (Meta, données transférées à Meta).')}{' '}
              <Link href={writtenPath('/legal/cookies', tr.locale)} className="underline hover:text-as-ink">{tr('En savoir plus')}</Link>
            </p>
            <p className="hidden sm:block text-sm text-as-muted leading-relaxed mb-4">{tr('Nous utilisons des cookies nécessaires au fonctionnement de VirtuAuto et, avec votre consentement, des cookies de mesure d\'audience (PostHog) pour améliorer le site et des cookies marketing (Meta/Facebook) pour mesurer l\'efficacité de nos publicités ; ces derniers impliquent un transfert de données à Meta. Voir notre')}{' '}
              <Link href={writtenPath('/legal/cookies', tr.locale)} className="underline hover:text-as-ink">{tr('politique de cookies')}</Link>{' '}{tr('et notre')}{' '}
              <Link href={writtenPath('/legal/privacy', tr.locale)} className="underline hover:text-as-ink">{tr('politique de confidentialité')}</Link>
              .
            </p>
            {/* One row of three. On a phone refuse and accept keep the same width, and
                « Personnaliser » takes what its text needs. */}
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-3 sm:gap-2.5">
              <button onClick={rejectAll} className={PRIMARY_BUTTON}>{tr('Tout refuser')}</button>
              <button onClick={() => setShowDetails(true)} className={CUSTOMISE_BUTTON}>{tr('Personnaliser')}</button>
              <button onClick={acceptAll} className={PRIMARY_BUTTON}>{tr('Tout accepter')}</button>
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display font-semibold text-as-ink text-base mb-1">{tr('Personnaliser mes préférences')}</h2>
            <p className="text-xs text-as-muted mb-4">{tr('Choisissez les cookies que vous acceptez, catégorie par catégorie.')}</p>

            <div className="flex flex-col gap-3 mb-5">
              <div className="flex items-center justify-between gap-4 p-3.5 rounded-card bg-as-cream border border-as-line">
                <div>
                  <p className="text-sm font-semibold text-as-ink">{tr('Nécessaires')}</p>
                  <p className="text-xs text-as-muted mt-0.5">{tr('Indispensables au fonctionnement du site (connexion, sécurité). Toujours actifs.')}</p>
                </div>
                <span className="shrink-0 text-xs font-medium text-as-muted px-2.5 py-1 rounded-full bg-as-ink/[0.08] whitespace-nowrap">{tr('Toujours actif')}</span>
              </div>

              <CategoryToggle
                title={tr('Mesure d\'audience')}
                description={tr('PostHog — statistiques de visite et enregistrement des sessions (champs de saisie masqués) pour améliorer le site.')}
                checked={draftAnalytics}
                onToggle={() => setDraftAnalytics(v => !v)}
              />

              <CategoryToggle
                title={tr('Marketing')}
                description={tr('Meta (Facebook) Pixel — mesure de l\'efficacité publicitaire. Implique un transfert de données à Meta.')}
                checked={draftMarketing}
                onToggle={() => setDraftMarketing(v => !v)}
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button onClick={() => setShowDetails(false)} className={OUTLINE_BUTTON}>{tr('Retour')}</button>
              <button
                onClick={() => savePreferences({ marketing: draftMarketing, analytics: draftAnalytics })}
                className="flex-1 min-h-11 px-5 py-3 rounded-card bg-as-action hover:bg-as-action-hover text-as-ink text-sm font-semibold transition-colors text-center"
              >{tr('Enregistrer mes choix')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
