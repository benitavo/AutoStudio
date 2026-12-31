'use client'

import { useEffect, useState } from 'react'
import { SkipLink } from '@/components/site/SkipLink'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import {
  UserRound, Wand2, FolderOpen,
  CreditCard, LogOut, Palette,
  AlertCircle, Loader2, RefreshCw, X, CircleArrowUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { identifyUser } from '@/lib/analytics/client'
import { PromoBanner } from './PromoBanner'
import { ProBanner, PRO_UPGRADE_HREF } from './app/ProBanner'
import { CREDITS_CHANGED_EVENT } from '@/lib/credits-events'
import { Logo } from '@/components/Logo'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { localizedPath } from '@/i18n/routing'
import { LanguageSelect } from '@/components/LanguageSelect'
import { ADMIN_NAV, PLAN_LABELS, useSignOut } from '@/components/app/account'

const VERIFY_DISMISS_KEY = 'virtuauto-verify-reminder-dismissed'
const PRO_PREVIEW_KEY = 'virtuauto-pro-preview'

// Non-blocking reminder for accounts that used their one free unverified generation
// (see /api/background-swap) — everything past that (second render, video, retouch, kit
// marketing, billing) needs a verified email, so this stays visible until they either
// verify or dismiss it for the session.
function VerifyReminderBanner() {
  const tr = useTr()
  const [dismissed, setDismissed] = useState(true)
  const [sending, setSending]     = useState(false)
  const [sent, setSent]           = useState(false)
  const [error, setError]         = useState<string | null>(null)

  useEffect(() => {
    setDismissed(sessionStorage.getItem(VERIFY_DISMISS_KEY) === '1')
  }, [])

  if (dismissed) return null

  const resend = async () => {
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/resend-verification', { method: 'POST' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(tr(d.error ?? 'Erreur inconnue'))
      } else {
        setSent(true)
      }
    } catch {
      setError(tr('Erreur inconnue'))
    } finally {
      setSending(false)
    }
  }

  const dismiss = () => {
    sessionStorage.setItem(VERIFY_DISMISS_KEY, '1')
    setDismissed(true)
  }

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex items-center gap-3 text-sm">
      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" strokeWidth={1.75} />
      <span className="flex-1 min-w-0 text-amber-900">
        {sent
          ? tr('E-mail de vérification envoyé — pensez à vérifier vos spams.')
          : tr('Vérifiez votre e-mail pour générer d\'autres rendus et accéder à la facturation.')}
      </span>
      {!sent && (
        <button onClick={resend} disabled={sending}
          className="inline-flex items-center gap-1.5 text-amber-700 hover:text-amber-900 font-semibold whitespace-nowrap disabled:opacity-60">
          {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}{tr('Renvoyer l\'e-mail')}</button>
      )}
      {error && <span className="text-rose-600 text-xs whitespace-nowrap">{error}</span>}
      <button onClick={dismiss} aria-label={tr('Masquer')} className="text-amber-400 hover:text-amber-700 shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}

const NAV = [
  { label: trKey('Créer'),    href: '/app/create',    icon: Wand2 },
  { label: 'Mes rendus',      href: '/app/library',   icon: FolderOpen },
  { label: 'Marque',          href: '/app/brand-kit', icon: Palette },
  { label: 'Abonnement',      href: '/app/billing',   icon: CreditCard },
]

const NAV_MOBILE = [
  { label: 'Créer',    href: '/app/create',    icon: Wand2 },
  { label: 'Rendus',   href: '/app/library',   icon: FolderOpen },
  { label: 'Plan',     href: '/app/billing',   icon: CreditCard },
  { label: trKey('Compte'), href: '/app/account', icon: UserRound },
]

// A renewal the card refused (webhooks/stripe): the credits wait for it, so it is said on every page
// until it is settled.
function PaymentLateBanner({ workspaceId, canPay }: { workspaceId: string; canPay: boolean }) {
  const tr = useTr()
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState(false)
  const openPortal = async () => {
    setOpening(true)
    setError(false)
    try {
      const res = await fetch('/api/billing/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId }) })
      const { url } = await res.json()
      if (!res.ok || !url) throw new Error('portal')
      window.location.href = url
    } catch {
      setError(true)
      setOpening(false)
    }
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-900 sm:px-6">
      <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <p className="min-w-[14rem] flex-1">{tr('Votre dernier paiement n’est pas passé. Mettez à jour votre carte pour recevoir vos crédits.')}</p>
      {canPay && <button type="button" onClick={() => void openPortal()} disabled={opening} className="min-h-11 font-semibold underline underline-offset-2 disabled:opacity-60">{opening ? tr('Ouverture…') : tr('Mettre à jour ma carte')}</button>}
      {error && <p className="w-full">{tr('Le portail de facturation est momentanément indisponible. Réessayez dans un instant.')}</p>}
    </div>
  )
}

// The page arrives from the server as a lazy node. Placed directly under a DOM element, React
// sometimes replayed that element while hydrating and gave up on the server's HTML (error #418,
// about one load in ten); a component in between is replayed instead, without harm.
function PageContent({ children }: { children: React.ReactNode }) {
  return children
}

interface WorkspaceSummary {
  workspaceId: string
  plan: string
  creditsRemaining: number
  /** One billing period's: a month, or a year. */
  creditsPerMonth: number
  subscriptionStatus: string
  renewalDate: Date | string | null
  role: string
  isSuperuser: boolean
}

interface InitialWorkspace extends WorkspaceSummary {
  name?: string | null
  email?: string | null
}

export default function AppLayoutClient({
  children, initialWorkspace, emailVerified,
}: {
  children: React.ReactNode
  initialWorkspace: InitialWorkspace | null
  emailVerified: boolean
}) {
  const tr = useTr()
  const pathname          = usePathname()
  const { data: session } = useSession()
  // Seeded from the server (layout.tsx already fetched this) — the sidebar shows real
  // numbers immediately instead of "—" while a client fetch resolves. The effect below
  // still refreshes once client-side to pick up anything that changed since that render.
  const [ws, setWs] = useState<WorkspaceSummary | null>(initialWorkspace)

  const userId    = session?.user?.id
  const userEmail = session?.user?.email
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetch('/api/me')
      .then(r => r.json())
      .then(d => {
        if (cancelled) return
        setWs({
          workspaceId:        d.workspaceId,
          plan:               d.plan ?? 'FREE',
          creditsRemaining:   d.creditsRemaining ?? 0,
          creditsPerMonth:    d.creditsPerMonth ?? 0,
          subscriptionStatus: d.subscriptionStatus ?? 'active',
          renewalDate:        d.renewalDate ?? null,
          role:               d.role ?? '',
          isSuperuser:        !!d.isSuperuser,
        })
        identifyUser(userId, { email: userEmail, plan: d.plan, workspaceId: d.workspaceId })
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [userId, userEmail])

  // A page that spent or was granted credits says so (credits-events.ts): the balance follows.
  useEffect(() => {
    const onChange = (e: Event) => {
      const total = (e as CustomEvent<number>).detail
      if (typeof total === 'number') setWs(prev => (prev ? { ...prev, creditsRemaining: total } : prev))
    }
    window.addEventListener(CREDITS_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(CREDITS_CHANGED_EVENT, onChange)
  }, [])

  const nav = ws?.isSuperuser ? [...NAV, ...ADMIN_NAV] : NAV
  const handleSignOut = useSignOut()

  // The server-rendered summary comes first: useSession() is always empty while this renders on
  // the server, so the sidebar used to show "You" until the client session had loaded.
  const displayName = initialWorkspace?.name ?? initialWorkspace?.email
    ?? session?.user?.name ?? session?.user?.email ?? tr('Vous')
  const planLabel   = ws?.plan ? tr(PLAN_LABELS[ws.plan] ?? ws.plan) : '—'
  const avatarChar  = displayName.charAt(0).toUpperCase()

  // Out of credits: a free account is offered the plans, a customer who already pays a top-up.
  const outOfCredits = ws?.creditsRemaining === 0
  const paying = !!ws && ws.plan !== 'FREE' && !ws.isSuperuser
  const paymentLate = paying && ['past_due', 'unpaid'].includes(ws.subscriptionStatus)
  // Said while there is still time to top up, to those whose credits come back on a date.
  const renewal = ws?.renewalDate ? new Date(ws.renewalDate).toLocaleDateString(tr.intl, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  // A superuser sees neither (unlimited credits), except in preview: ?apercu-pro=1 shows them what a
  // free account sees, kept for the session across pages; ?apercu-pro=0 ends it.
  const [proPreview, setProPreview] = useState(false)
  useEffect(() => {
    try {
      const asked = new URLSearchParams(window.location.search).get('apercu-pro')
      if (asked === '1') sessionStorage.setItem(PRO_PREVIEW_KEY, '1')
      if (asked === '0') sessionStorage.removeItem(PRO_PREVIEW_KEY)
      setProPreview(sessionStorage.getItem(PRO_PREVIEW_KEY) === '1')
    } catch { /* storage unavailable: no preview */ }
  }, [pathname])
  const previewingPro = proPreview && !!ws?.isSuperuser
  // Below Pro, the sidebar offers it; a free account also sees the band above every page.
  const belowPro = previewingPro || (!!ws && !ws.isSuperuser && ['FREE', 'MINI', 'ESSENTIAL'].includes(ws.plan))
  const showsProBanner = previewingPro || (ws?.plan === 'FREE' && !ws.isSuperuser)
  const runningLow = paying && !paymentLate && !outOfCredits && !!ws.renewalDate && ws.creditsRemaining <= ws.creditsPerMonth * 0.1

  return (
    <div className="min-h-screen bg-as-cream text-as-ink flex">
      <SkipLink />
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[210px] shrink-0 flex-col border-r border-as-line bg-white lg:flex">
        <Link href={localizedPath('/', tr.locale)} aria-label={tr('VirtuAuto, site public')} className="flex items-center h-16 px-5 border-b border-as-line">
          <Logo className="h-8" />
        </Link>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {nav.map(item => {
            const active = !!pathname?.startsWith(item.href)
            return (
              <Link key={item.href} href={item.href}
                className={cn(
                  'relative flex items-center gap-3 h-9 px-3 rounded-xl text-sm font-medium transition-all',
                  active
                    ? 'bg-as-cream text-as-amber border border-accent-200/80'
                    : 'text-as-muted hover:text-as-ink hover:bg-charcoal/[0.06]',
                )}>
                {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-as-action" />}
                <item.icon className={cn('w-[17px] h-[17px] shrink-0', active ? 'text-as-amber' : 'text-as-muted')} strokeWidth={1.75} />
                {tr(item.label)}
              </Link>
            )
          })}
        </nav>

        <div className="border-t border-as-line p-3 space-y-2">
          {belowPro && (
            <Link
              href={PRO_UPGRADE_HREF}
              className="flex h-10 items-center justify-center gap-2 rounded-xl bg-as-action px-3 text-sm font-semibold text-as-ink transition-colors hover:bg-as-action-hover"
            >
              <CircleArrowUp className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
              {tr('Passer en Pro')}
            </Link>
          )}
          {/* Present on every /app page (this is the persistent sidebar) — the single most
              reliable place to catch a user at 0 credits regardless of which page they're on. */}
          <Link
            href={outOfCredits ? (paying ? '/app/billing?topup=1' : '/app/billing?upgrade=1') : '/app/billing'}
            className={cn(
              'flex items-center justify-between px-3 py-2 rounded-xl border transition-colors',
              outOfCredits
                ? 'bg-rose-50 border-rose-200 hover:border-rose-300 animate-pulse'
                : 'bg-as-cream border-as-line hover:border-accent-300',
            )}
          >
            <span className={cn('text-xs', outOfCredits ? 'text-rose-600' : 'text-as-muted')}>
              {outOfCredits ? (paying ? tr('Recharger') : tr('S\'abonner')) : tr('Crédits')}
            </span>
            <span className={cn('text-sm font-semibold tabular-nums', outOfCredits ? 'text-rose-700' : 'text-as-amber')}>
              {!ws ? '—' : ws.isSuperuser ? tr('Illimités') : ws.creditsRemaining.toLocaleString(tr.intl)}
            </span>
          </Link>
          <LanguageSelect />
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Link href="/app/account" aria-label={tr('Mon compte')} aria-current={pathname === '/app/account' ? 'page' : undefined} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg hover:bg-charcoal/[0.06]">
            <div className="w-7 h-7 rounded-lg bg-accent-100 border border-as-line flex items-center justify-center shrink-0">
              <span className="text-xs font-bold text-as-amber">{avatarChar}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] font-medium text-as-ink truncate">{displayName}</div>
              <div className="text-[10px] text-as-muted truncate">{planLabel}</div>
            </div>
            </Link>
            <button
              onClick={handleSignOut}
              className="text-as-muted hover:text-rose-500 transition-colors p-1 rounded hover:bg-rose-50"
              title={tr('Déconnexion')}
              aria-label={tr('Déconnexion')}
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {showsProBanner && <ProBanner />}
        {/* No fixed header to account for here (unlike the marketing Nav) — this layout is a
            plain flex column, so the banners just push `main` down normally. */}
        {!emailVerified && <VerifyReminderBanner />}
        {paymentLate && <PaymentLateBanner workspaceId={ws.workspaceId} canPay={['OWNER', 'ADMIN'].includes(ws.role)} />}
        {runningLow && (
          <div className="flex flex-wrap items-center gap-x-4 border-b border-as-line bg-white px-4 py-1 text-sm sm:px-6">
            <p>{ws.creditsRemaining === 1 ? tr('Il vous reste 1 crédit jusqu’au {0}.', [renewal]) : tr('Il vous reste {0} crédits jusqu’au {1}.', [ws.creditsRemaining.toLocaleString(tr.intl), renewal])}</p>
            <Link href="/app/billing?topup=1" className="inline-flex min-h-11 items-center font-semibold text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Recharger')}</Link>
          </div>
        )}
        <PromoBanner ctaHref="/app/billing" />
        {/* Below lg the window scrolls, not main (the layout is min-h-screen, not h-screen), so
            overflow-auto made main a scroll container that never scrolls and broke every sticky
            child (the editor's Generate button). overflow-x: clip still cuts wide content
            without making main a scroll container. The same at lg on « Créer », whose price stays
            in sight beside a long page. */}
        <main id="contenu" className={cn('flex-1 min-w-0 overflow-x-clip pb-16 lg:pb-0', !pathname?.startsWith('/app/create') && 'lg:overflow-auto')}><PageContent>{children}</PageContent></main>
      </div>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 h-16 bg-white border-t border-as-line flex">
        {NAV_MOBILE.map(it => {
          const active = !!pathname?.startsWith(it.href)
          return (
            <Link key={it.href} href={it.href}
              className={cn('flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors',
                active ? 'text-as-amber' : 'text-as-muted')}>
              <span className="relative">
                <it.icon className="w-5 h-5" strokeWidth={1.75} aria-hidden />
                {it.href === '/app/billing' && ws && !ws.isSuperuser && (
                  <span aria-hidden className={cn('absolute -top-1.5 left-3.5 min-w-5 rounded-full border border-white px-1 text-center text-[11px] font-semibold leading-4 tabular-nums', outOfCredits ? 'bg-rose-700 text-white' : 'bg-as-ink text-as-cream')}>{ws.creditsRemaining.toLocaleString(tr.intl)}</span>
                )}
              </span>
              <span className="text-[11px] font-medium">{tr(it.label)}
                {it.href === '/app/billing' && ws && !ws.isSuperuser && <span className="sr-only">{', '}{tr('{0} crédit{1}', [ws.creditsRemaining.toLocaleString(tr.intl), ws.creditsRemaining === 1 ? '' : 's'])}</span>}
              </span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
