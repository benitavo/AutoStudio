'use client'

import { Suspense, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { signIn } from 'next-auth/react'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { useTr } from '@/i18n/tr'

function ResetPasswordForm() {
  const tr = useTr()
  const params   = useSearchParams()
  const token    = params.get('token') ?? ''
  const email    = params.get('email') ?? ''

  const [password,  setPassword]  = useState('')
  const [password2, setPassword2] = useState('')
  const [loading,   setLoading]   = useState(false)
  const [done,      setDone]      = useState(false)
  const [error,     setError]     = useState<string | null>(null)
  const [linkDead,  setLinkDead]  = useState(false)

  const mismatch  = password2.length > 0 && password !== password2
  const tooShort  = password.length > 0 && password.length < 8
  const canSubmit = password.length >= 8 && password === password2 && !!token && !!email

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setLoading(true)
    setError(null)
    try {
      const res  = await fetch('/api/auth/reset-password', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ token, email, password }),
      })
      const data = await res.json()
      if (!res.ok) { setLinkDead(data.error === 'Lien invalide ou expiré.'); setError(tr(data.error ?? 'Erreur inconnue')); return }
      setDone(true)
      // Straight into the account: typing the new password a third time only loses people. It also
      // replaces the session of whoever was signed in on this browser.
      const signedIn = await signIn('credentials', { email, password, redirect: false }).catch(() => null)
      window.location.assign(signedIn && !signedIn.error ? '/app' : '/signin')
    } catch {
      setError(tr('Une erreur est survenue. Veuillez réessayer.'))
    } finally {
      setLoading(false)
    }
  }

  if (!token || !email) {
    return (
      <div className="text-center">
        <AlertCircle className="w-12 h-12 text-[#8A2A1C] mx-auto mb-4" strokeWidth={1.5} />
        <h1 className="font-display mb-2 text-[2rem] font-extrabold leading-tight text-as-ink">{tr('Lien invalide')}</h1>
        <p className="text-as-muted text-[15px] mb-6">{tr('Ce lien est invalide ou a expiré.')}</p>
        <Link href="/forgot-password" className="text-sm text-as-amber hover:text-as-amber font-medium">{tr('Demander un nouveau lien →')}</Link>
      </div>
    )
  }

  if (done) {
    return (
      <div className="text-center">
        <CheckCircle className="w-12 h-12 text-as-amber mx-auto mb-4" strokeWidth={1.5} />
        <h1 className="font-display mb-2 text-[2rem] font-extrabold leading-tight text-as-ink">{tr('Mot de passe mis à jour !')}</h1>
        <p className="text-as-muted text-[15px]">{tr('Nous vous connectons à votre espace…')}</p>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="auth-title font-display">
          {tr('Choisissez un')}<br />{tr('nouveau mot de passe.')}
        </h1>
        <p className="mt-2 text-as-muted">
          {tr('Pour le compte')}{' '}<strong>{email}</strong>.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="password" className="auth-label">{tr('Nouveau mot de passe')}</label>
          <PasswordInput
            id="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={tr('8 caractères minimum')}
          />
          {tooShort && <p className="text-xs text-[#8A2A1C]">{tr('Au moins 8 caractères requis.')}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password2" className="auth-label">{tr('Confirmer le mot de passe')}</label>
          <PasswordInput
            id="password2"
            required
            autoComplete="new-password"
            value={password2}
            onChange={e => setPassword2(e.target.value)}
            placeholder="••••••••"
          />
          {mismatch && <p className="text-xs text-[#8A2A1C]">{tr('Les mots de passe ne correspondent pas.')}</p>}
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#8A2A1C] bg-[#FDF1EF] border border-[#E9B7B0] rounded-card px-4 py-3">
            {error}{' '}
            {linkDead && (
              <Link href="/forgot-password" className="underline">{tr('Demander un nouveau lien')}</Link>
            )}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || !canSubmit}
          className="btn btn-primary btn-lg mt-1 w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? <><Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} aria-hidden="true" /> {tr('Enregistrement…')}</>
            : <><span>{tr('Enregistrer le mot de passe')}</span><ArrowRight className="w-4 h-4" strokeWidth={2.5} /></>
          }
        </button>
      </form>
    </div>
  )
}

export default function ResetPasswordPage() {
  const tr = useTr()
  return (
    <Suspense fallback={<div className="text-as-muted text-sm">{tr('Chargement…')}</div>}>
      <ResetPasswordForm />
    </Suspense>
  )
}
