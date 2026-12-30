'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Mail, ArrowRight, Loader2, CheckCircle } from 'lucide-react'
import { useTr } from '@/i18n/tr'

export default function ForgotPasswordPage() {
  const tr = useTr()
  const [email,   setEmail]   = useState('')
  const [loading, setLoading] = useState(false)
  const [done,    setDone]    = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(tr(d.error ?? 'Une erreur est survenue. Veuillez réessayer.'))
        return
      }
      setDone(true)
    } catch {
      setError(tr('Une erreur est survenue. Veuillez réessayer.'))
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <div className="text-center">
        <CheckCircle className="w-12 h-12 text-as-amber mx-auto mb-4" strokeWidth={1.5} />
        <h1 className="font-display mb-2 text-[2rem] font-extrabold leading-tight text-as-ink">{tr('Email envoyé !')}</h1>
        <p className="text-as-muted text-[15px] leading-relaxed mb-6">{tr('Si un compte existe pour')}{' '}<strong>{email}</strong>{tr(', vous recevrez un lien dans quelques minutes.')}</p>
        <p className="text-sm text-as-muted">{tr('Vérifiez aussi vos spams.')}</p>
        <Link href="/signin" className="mt-8 inline-flex items-center gap-1.5 text-sm text-as-amber hover:text-as-amber font-medium">{tr('← Retour à la connexion')}</Link>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="auth-title font-display">
          {tr('Réinitialiser')}<br />{tr('votre mot de passe.')}
        </h1>
        <p className="mt-2 text-as-muted">
          {tr('Entrez votre email et nous vous enverrons un lien de réinitialisation.')}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="auth-label">{tr('Email')}</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-as-muted" aria-hidden="true" strokeWidth={1.75} />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder={tr('vous@exemple.fr')}
              className="auth-input"
            />
          </div>
        </div>

        {error && <p role="alert" className="rounded-card border border-[#E9B7B0] bg-[#FDF1EF] px-4 py-3 text-sm text-[#8A2A1C]">{error}</p>}

        <button
          type="submit"
          disabled={loading || !email}
          className="btn btn-primary btn-lg mt-1 w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? <><Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} aria-hidden="true" /> {tr('Envoi…')}</>
            : <><span>{tr('Envoyer le lien')}</span><ArrowRight className="w-4 h-4" strokeWidth={2.5} /></>
          }
        </button>
      </form>

      <div className="mt-6 text-center">
        <Link href="/signin" className="hit-area relative text-sm text-as-muted hover:text-as-amber transition-colors">{tr('← Retour à la connexion')}</Link>
      </div>
    </div>
  )
}
