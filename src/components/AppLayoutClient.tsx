'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import {
  CarFront, Clapperboard, LayoutDashboard, Wand2, FolderOpen,
  CreditCard, LogOut, Palette,
  AlertCircle, Loader2, RefreshCw, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { identifyUser } from '@/lib/analytics/client'
import { PromoBanner } from './PromoBanner'
import { CREDITS_CHANGED_EVENT } from '@/lib/credits-events'
import { Logo } from '@/components/Logo'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { localizedPath } from '@/i18n/routing'
import { LanguageSelect } from '@/components/LanguageSelect'
import { ADMIN_NAV, PLAN_LABELS, useSignOut } from '@/components/app/account'

const VERIFY_DISMISS_KEY = 'virtuauto-verify-reminder-dismissed'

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
  { label: 'Tableau de bord', href: '/app',           icon: LayoutDashboard },
  { label: trKey('Mon parc'), href: '/app/vehicles',  icon: CarFront },
  { label: 'Générateur',      href: '/app/editor',    icon: Wand2 },
  { label: trKey('Vidéo'),    href: '/app/video/studio',     icon: Clapperboard },
  { label: 'Mes rendus',      href: '/app/library',   icon: FolderOpen },
  { label: 'Marque',          href: '/app/brand-kit', icon: Palette },
  { label: 'Abonnement',      href: '/app/billing',   icon: CreditCard },
]

const NAV_MOBILE = [
  { label: 'Accueil',  href: '/app',           icon: LayoutDashboard },
  { label: trKey('Parc'), href: '/app/vehicles', icon: CarFront },
  { label: 'Générer',  href: '/app/editor',    icon: Wand2 },
  { label: 'Vidéo',    href: '/app/video/studio',     icon: Clapperboard },
  { label: 'Rendus',   href: '/app/library',   icon: FolderOpen },
  { label: 'Plan',     href: '/app/billing',   icon: CreditCard },
]

// The page arrives from the server as a lazy node. Placed directly under a DOM element, React
// sometimes replayed that element while hydrating and gave up on the server's HTML (error #418,
// about one load in ten); a component in between is replayed instead, without harm.
function PageContent({ children }: { children: React.ReactNode }) {
  return children
}

interface WorkspaceSummary {
  workspaceId:      string
  plan:             string
  creditsRemaining: number
  isSuperuser:      boolean
}

interface InitialWorkspace {
  workspaceId: string
  plan: string
  creditsRemaining: number
  isSuperuser: boolean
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
          workspaceId:      d.workspaceId,
          plan:             d.plan ?? 'FREE',
          creditsRemaining: d.creditsRemaining ?? 0,
          isSuperuser:      !!d.isSuperuser,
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
  const paying = !!ws && ws.plan !== 'FREE'

  return (
    <div className="min-h-screen bg-as-cream text-as-ink flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-[210px] shrink-0 flex-col border-r border-as-line bg-white">
        <Link href={localizedPath('/', tr.locale)} aria-label={tr('VirtuAuto, site public')} className="flex items-center h-16 px-5 border-b border-as-line">
          <Logo className="h-5" />
        </Link>

        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {nav.map(item => {
            const active = item.href === '/app'
              ? pathname === '/app'
              : !!pathname?.startsWith(item.href.replace('/studio', ''))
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
            <div className="w-7 h-7 rounded-lg bg-accent-100 border border-as-line flex items-center justify-center shrink-0">
              <span className="text-xs font-bold text-as-amber">{avatarChar}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] font-medium text-as-ink truncate">{displayName}</div>
              <div className="text-[10px] text-as-muted truncate">{planLabel}</div>
            </div>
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
        {/* No fixed header to account for here (unlike the marketing Nav) — this layout is a
            plain flex column, so the banners just push `main` down normally. */}
        {!emailVerified && <VerifyReminderBanner />}
        <PromoBanner ctaHref="/app/billing" />
        {/* Below lg the window scrolls, not main (the layout is min-h-screen, not h-screen), so
            overflow-auto made main a scroll container that never scrolls and broke every sticky
            child (the editor's Generate button). overflow-x: clip still cuts wide content
            without making main a scroll container. lg+ unchanged. */}
        <main className="flex-1 min-w-0 overflow-x-clip lg:overflow-auto pb-16 lg:pb-0"><PageContent>{children}</PageContent></main>
      </div>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 h-16 bg-white border-t border-as-line flex">
        {NAV_MOBILE.map(it => {
          const active = it.href === '/app' ? pathname === '/app' : !!pathname?.startsWith(it.href.replace('/studio', ''))
          return (
            <Link key={it.href} href={it.href}
              className={cn('flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors',
                active ? 'text-as-amber' : 'text-as-muted')}>
              <it.icon className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-[11px] font-medium">{tr(it.label)}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
