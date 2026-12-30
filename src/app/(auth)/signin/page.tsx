'use client'

import { Suspense, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Mail, Loader2 } from 'lucide-react'
import { signIn } from 'next-auth/react'
import { GoogleSignInSection } from '@/components/auth/GoogleSignIn'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { safeCallback } from '@/lib/safe-callback'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'

// Why the visitor lands here from an email's link while signed out (api/auth/verify-email).
const NOTICES: Record<string, string> = {
  verified: trKey('Votre adresse est confirmée. Connectez-vous pour continuer.'),
  link: trKey('Ce lien a déjà servi ou a expiré. Connectez-vous : si votre adresse reste à confirmer, vous pourrez demander un nouveau lien.'),
}

function SignInForm() {
  const tr = useTr()
  const params = useSearchParams()
  const callbackUrl = params.get('callbackUrl')
  const next = safeCallback(callbackUrl)
  const notice = NOTICES[params.get('notice') ?? '']
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email) return
    setLoading(true)
    setError(null)

    const result = await signIn('credentials', { email, password, redirect: false })

    if (result?.error) {
      setError(result.code === 'too_many_attempts'
        ? tr('Trop de tentatives. Réessayez dans un quart d\'heure, ou réinitialisez votre mot de passe.')
        : tr('Email ou mot de passe incorrect. Vérifiez-les, ou réinitialisez votre mot de passe.'))
      setLoading(false)
      return
    }

    // A full page load: the app is another document (RootDocument), and nothing still on its way may bring the old session back.
    window.location.assign(next)
  }

  return (
    <div>
      <h1 className="auth-title font-display">{tr('Se connecter')}</h1>
      <p className="mt-2 text-as-muted">
        {tr('Pas encore de compte ?')}{' '}
        <Link href={callbackUrl ? `/signup?callbackUrl=${encodeURIComponent(next)}` : '/signup'} className="font-semibold text-as-amber underline underline-offset-4">{tr('Créer un compte gratuit')}</Link>
      </p>

      {notice && <p role="status" className="mt-4 rounded-card border border-as-line bg-as-surface px-4 py-3 text-sm leading-relaxed text-as-ink">{tr(notice)}</p>}

      <div className="mt-8">
        <GoogleSignInSection label={tr('Continuer avec Google')} callbackUrl={next} />
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="email" className="auth-label">{tr('Email')}</label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-as-muted" strokeWidth={1.75} aria-hidden="true" />
            <input id="email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={tr('vous@garage.fr')} className="auth-input" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="auth-label">{tr('Mot de passe')}</label>
            <Link href="/forgot-password" className="text-sm text-as-muted underline-offset-4 hover:text-as-ink hover:underline">{tr('Mot de passe oublié ?')}</Link>
          </div>
          <div className="mt-1.5">
            <PasswordInput id="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
        </div>

        {error && <p role="alert" className="rounded-card border border-[#E9B7B0] bg-[#FDF1EF] px-4 py-3 text-sm text-[#8A2A1C]">{error}</p>}

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg mt-1 w-full disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" /> {tr('Connexion…')}</> : tr('Se connecter')}
        </button>
      </form>
    </div>
  )
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInForm />
    </Suspense>
  )
}
