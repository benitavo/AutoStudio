'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { Mail, RefreshCw, AlertCircle, Loader2 } from 'lucide-react'
import { afterSignup } from '@/lib/after-signup'
import { useTr } from '@/i18n/tr'

function CheckEmailContent() {
  const tr = useTr()
  const params  = useSearchParams()
  const error   = params.get('error')
  const isNew   = params.get('new') === '1'
  const next    = afterSignup(params.get('callbackUrl'))
  const [sent,     setSent]     = useState(false)
  const [loading,  setLoading]  = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [resendErr, setResendErr] = useState<string | null>(null)

  // The email is often confirmed on another device, or in another tab: this page moves on by itself.
  useEffect(() => {
    let stopped = false
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const me = await fetch('/api/me').then(r => (r.ok ? r.json() : null)).catch(() => null)
      if (!stopped && me?.emailVerified) window.location.replace(next)
    }
    void check()
    const timer = window.setInterval(check, 15_000)
    document.addEventListener('visibilitychange', check)
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [next])

  // A user on this page already has a session (just an unverified one) — a plain link to
  // /signin bounced them straight back here: the middleware sees an authenticated user on
  // a guest-only route and redirects to /app, whose layout sees the unverified email and
  // redirects right back to /check-email. Signing out first breaks that loop.
  const backToSignIn = async () => {
    setSigningOut(true)
    await signOut({ redirect: false })
    window.location.assign('/signin')
  }

  const resend = async () => {
    setLoading(true)
    setResendErr(null)
    try {
      const res = await fetch('/api/auth/resend-verification', { method: 'POST' })
      if (!res.ok) {
        const d = await res.json()
        setResendErr(tr(d.error ?? 'Erreur inconnue'))
      } else {
        setSent(true)
      }
    } catch {
      setResendErr(tr('Une erreur est survenue. Réessayez.'))
    } finally {
      setLoading(false)
    }
  }

  if (error === 'expired') {
    return (
      <div className="text-center">
        <AlertCircle className="w-12 h-12 text-as-amber mx-auto mb-4" strokeWidth={1.5} />
        <h1 className="font-display mb-2 text-[2rem] font-extrabold leading-tight text-as-ink">{tr('Lien expiré')}</h1>
        <p className="text-as-muted text-[15px] mb-6">{tr('Ce lien de vérification a expiré (valable 24h). Demandez-en un nouveau.')}</p>
        <button onClick={resend} disabled={loading || sent}
          className="btn btn-primary disabled:opacity-60">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {sent ? tr('Email envoyé !') : tr('Renvoyer un lien')}
        </button>
      </div>
    )
  }

  if (error === 'invalid') {
    return (
      <div className="text-center">
        <AlertCircle className="w-12 h-12 text-[#8A2A1C] mx-auto mb-4" strokeWidth={1.5} />
        <h1 className="font-display mb-2 text-[2rem] font-extrabold leading-tight text-as-ink">{tr('Lien invalide')}</h1>
        <p className="text-as-muted text-[15px] mb-6">{tr('Ce lien n\'est pas valide.')}</p>
        <button onClick={resend} disabled={loading || sent}
          className="btn btn-primary disabled:opacity-60">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {sent ? tr('Email envoyé !') : tr('Recevoir un nouveau lien')}
        </button>
      </div>
    )
  }

  return (
    <div className="text-center">
      <div className="w-16 h-16 rounded-card bg-as-surface border border-as-line flex items-center justify-center mx-auto mb-5">
        <Mail className="w-8 h-8 text-as-amber" strokeWidth={1.5} />
      </div>
      <h1 className="font-display mb-2 text-[2rem] font-extrabold leading-tight text-as-ink">{tr('Vérifiez votre boîte mail')}</h1>
      <p className="text-as-muted text-[15px] leading-relaxed mb-8">{tr('Nous vous avons envoyé un email avec un lien de confirmation.')}<br />{tr('Cliquez dessus pour activer votre compte.')}</p>

      <div className="bg-as-surface border border-as-line rounded-card p-5 mb-6 text-left">
        <p className="mb-2 text-sm font-bold text-as-ink">{tr('À faire')}</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-as-muted marker:font-semibold marker:text-as-amber">
          <li>{tr('Ouvrez votre boîte mail')}</li>
          <li>{tr('Cherchez un email de')}{' '}<strong>{tr('VirtuAuto')}</strong>{' '}{tr('(pensez à vérifier vos spams)')}</li>
          <li>{tr('Cliquez sur le bouton de confirmation')}</li>
        </ol>
      </div>

      {/* One render is allowed before the address is confirmed (api/background-swap): a new customer
          sees the result now rather than waiting for an email. */}
      <Link href={isNew ? next : '/app'} className={`btn ${isNew ? 'btn-primary btn-lg' : 'btn-secondary'} mb-6 w-full text-center`}>
        {isNew ? tr('Faire mon premier rendu sans attendre') : tr('Retour à mon espace')}
      </Link>

      {sent ? (
        <p role="status" className="text-sm text-as-amber font-medium mb-3">{tr('✓ Nouvel email envoyé !')}</p>
      ) : (
        <button onClick={resend} disabled={loading}
          className="hit-area relative inline-flex items-center gap-2 text-sm text-as-muted hover:text-as-amber transition-colors disabled:opacity-60">
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}{tr('Renvoyer l\'email')}</button>
      )}

      {resendErr && <p role="alert" className="text-sm text-[#8A2A1C] mt-2">{resendErr}</p>}

      <div className="mt-8 pt-6 border-t border-as-ink/[0.07]">
        <button onClick={backToSignIn} disabled={signingOut}
          className="hit-area relative text-sm text-as-muted hover:text-as-amber transition-colors disabled:opacity-60">{tr('← Retour à la connexion')}</button>
      </div>
    </div>
  )
}

export default function CheckEmailPage() {
  const tr = useTr()
  return (
    <Suspense fallback={<div className="text-as-muted text-sm text-center">{tr('Chargement…')}</div>}>
      <CheckEmailContent />
    </Suspense>
  )
}
