'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { useConsent } from './ConsentProvider'
import { useTr } from '@/i18n/tr'

// CNIL requires "refuse" to be exactly as easy and visually prominent as "accept" — no
// dark pattern where accept is a bold brand-colored button and refuse is a faint link.
// All three actions below share the same size/weight; only "Personnaliser" is visually
// distinct (outline instead of solid), and it's still a full-size button, not a footnote.
const PRIMARY_BUTTON = 'px-5 py-3 rounded-xl bg-offwhite text-charcoal text-sm font-semibold hover:bg-offwhite-300 transition-colors text-center'
const OUTLINE_BUTTON = 'px-5 py-3 rounded-xl border border-charcoal/[0.18] text-charcoal text-sm font-semibold hover:bg-charcoal/[0.06] transition-colors text-center'

function CategoryToggle({ title, description, checked, onToggle }: {
  title: string
  description: string
  checked: boolean
  onToggle: () => void
}) {
  const tr = useTr()
  return (
    <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-charcoal/[0.04] border border-charcoal/[0.08]">
      <div>
        <p className="text-sm font-semibold text-charcoal">{title}</p>
        <p className="text-xs text-charcoal/50 mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={tr('Autoriser : {0}', [title])}
        onClick={onToggle}
        className={cn(
          'hit-area shrink-0 w-11 h-6 rounded-full transition-colors relative',
          checked ? 'bg-accent-500' : 'bg-offwhite/15',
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

  return (
    <div
      data-cookie-banner=""
      data-pending={status === 'unknown' ? '' : undefined}
      role="dialog"
      aria-modal="false"
      aria-label={tr('Préférences de cookies')}
      className="fixed inset-x-0 bottom-0 z-[100] px-3 pb-3 sm:px-6 sm:pb-6"
    >
      <div
        className="mx-auto max-w-3xl rounded-2xl sm:rounded-3xl border border-charcoal/[0.10] bg-white shadow-card-hover p-4 sm:p-6"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        {!showDetails ? (
          <>
            {/* On a phone the full notice below took half the first screen (mobile audit,
                2026-12-07): this short version keeps what consent needs (purposes, PostHog,
                Meta and the transfer to Meta, a link to the full policy); the categories are
                spelled out under « Personnaliser » and in the cookie policy. */}
            <p className="sm:hidden text-sm text-charcoal/70 leading-relaxed mb-3">{tr('Avec votre accord, nous utilisons des cookies de mesure d\'audience (PostHog) et marketing (Meta, avec transfert de données à Meta). Les cookies nécessaires restent toujours actifs.')}{' '}
              <Link href="/legal/cookies" className="underline hover:text-charcoal">{tr('En savoir plus')}</Link>
            </p>
            <p className="hidden sm:block text-sm text-charcoal/70 leading-relaxed mb-4">{tr('Nous utilisons des cookies nécessaires au fonctionnement d\'AutoStudio et, avec votre consentement, des cookies de mesure d\'audience (PostHog) pour améliorer le site et des cookies marketing (Meta/Facebook) pour mesurer l\'efficacité de nos publicités ; ces derniers impliquent un transfert de données à Meta. Voir notre')}{' '}
              <Link href="/legal/cookies" className="underline hover:text-charcoal">{tr('politique de cookies')}</Link>{' '}{tr('et notre')}{' '}
              <Link href="/legal/privacy" className="underline hover:text-charcoal">{tr('politique de confidentialité')}</Link>
              .
            </p>
            {/* Phone: refuse and accept side by side at the same size, « Personnaliser » full
                width under them (two rows instead of three). From sm: one row of three. */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
              <button onClick={rejectAll} className={PRIMARY_BUTTON}>{tr('Tout refuser')}</button>
              <button onClick={() => setShowDetails(true)} className={cn(OUTLINE_BUTTON, 'col-span-2 order-last sm:col-span-1 sm:order-none')}>{tr('Personnaliser')}</button>
              <button onClick={acceptAll} className={PRIMARY_BUTTON}>{tr('Tout accepter')}</button>
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display font-semibold text-charcoal text-base mb-1">{tr('Personnaliser mes préférences')}</h2>
            <p className="text-xs text-charcoal/45 mb-4">{tr('Choisissez les cookies que vous acceptez, catégorie par catégorie.')}</p>

            <div className="flex flex-col gap-3 mb-5">
              <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-charcoal/[0.04] border border-charcoal/[0.08]">
                <div>
                  <p className="text-sm font-semibold text-charcoal">{tr('Nécessaires')}</p>
                  <p className="text-xs text-charcoal/50 mt-0.5">{tr('Indispensables au fonctionnement du site (connexion, sécurité). Toujours actifs.')}</p>
                </div>
                <span className="shrink-0 text-xs font-medium text-charcoal/40 px-2.5 py-1 rounded-full bg-charcoal/[0.08] whitespace-nowrap">{tr('Toujours actif')}</span>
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
                className="flex-1 px-5 py-3 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold transition-colors text-center"
              >{tr('Enregistrer mes choix')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
