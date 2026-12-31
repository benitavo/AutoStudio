'use client'

import { Suspense, useState, useEffect, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Mail, User, Building2, Check, Loader2, Phone } from 'lucide-react'
import { signIn } from 'next-auth/react'
import { trackEvent } from '@/lib/meta'
import { GoogleSignInSection } from '@/components/auth/GoogleSignIn'
import { hasPendingUpload } from '@/lib/pending-upload'
import { useTr } from '@/i18n/tr'
import { writtenPath } from '@/i18n/routing-config'
import { afterSignup } from '@/lib/after-signup'
import { normalizePhone } from '@/lib/phone'
import { PLAN_NAMES, rememberChosenPlan } from '@/lib/chosen-plan'
import { PasswordInput } from '@/components/auth/PasswordInput'

function validatePassword(pwd: string): string | null {
  if (pwd.length < 8) return 'Au moins 8 caractères.'
  if (pwd.length > 200) return 'Le mot de passe est trop long.'
  if (!/[A-Za-z]/.test(pwd)) return 'Ajoutez au moins une lettre.'
  if (!/\d/.test(pwd)) return 'Ajoutez au moins un chiffre.'
  return null
}

// The pricing cards link here with ?plan=: the account starts on the free plan (paying needs a
// confirmed email), so the page says where the chosen plan is activated rather than ignoring it.
function SignUpForm() {
  const tr = useTr()
  const router = useRouter()
  const params = useSearchParams()
  const planId = params.get('plan')
  const interval = params.get('interval')
  const callbackUrl = params.get('callbackUrl')
  const next = afterSignup(callbackUrl)
  const chosenPlan = PLAN_NAMES[planId ?? '']
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [freeCredits, setFreeCredits] = useState<number | null>(null)
  const [photoWaiting, setPhotoWaiting] = useState(false)

  useEffect(() => rememberChosenPlan(planId, interval), [planId, interval])
  useEffect(() => { void hasPendingUpload().then(setPhotoWaiting) }, [])

  useEffect(() => {
    fetch('/api/pricing')
      .then(r => r.json())
      .then(d => setFreeCredits(d.plans?.find((p: { id: string }) => p.id === 'FREE')?.credits ?? null))
      .catch(() => {})
  }, [])

  const benefits = [
    freeCredits
      ? tr('{0} crédit{1} offert{2} à l’inscription, sans carte bancaire', [freeCredits, freeCredits === 1 ? '' : 's', freeCredits === 1 ? '' : 's'])
      : tr('Des crédits offerts à l’inscription, sans carte bancaire'),
    tr('Votre premier rendu dès l’inscription'),
    tr('Sans engagement, résiliable à tout moment'),
  ]

  const pwdError = password.length > 0 ? validatePassword(password) : null
  // Required by /api/auth/register since 2026-12-12 (src/lib/phone.ts).
  const phoneOk = !!normalizePhone(phone)
  const valid = name.trim().length > 1 && /\S+@\S+\.\S+/.test(email) && phoneOk && !validatePassword(password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // The button stays active: a click on an incomplete form says what is missing.
    if (!valid) {
      setError(
        name.trim().length < 2 ? tr('Indiquez votre nom.')
          : !/\S+@\S+\.\S+/.test(email) ? tr('Indiquez une adresse email valide.')
            : !phoneOk ? tr('Indiquez un numéro de téléphone valide.')
              : tr('Mot de passe : {0}', [tr(validatePassword(password) ?? '').toLowerCase()]),
      )
      return
    }
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name: name.trim(), companyName: companyName.trim() || undefined, phone }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(tr(body.error ?? 'Le compte n’a pas pu être créé. Réessayez dans un instant.'))
        setLoading(false)
        return
      }

      // Fires here, after the server has created the account, not on the button click: a
      // validation failure or a duplicate email never counts as a registration.
      trackEvent('CompleteRegistration', { email })

      const signInResult = await signIn('credentials', { email, password, redirect: false })
      if (signInResult?.error) {
        setError(tr('Votre compte est créé : connectez-vous pour continuer.'))
        setLoading(false)
        router.push(`/signin?callbackUrl=${encodeURIComponent(next)}`)
        return
      }

      // A photo dropped on the home page waits in this browser: the new account goes straight to
      // « Créer », which opens it (one render is allowed before the email is confirmed).
      window.location.assign((await hasPendingUpload()) ? '/app/create?goal=photos' : `/check-email?new=1&callbackUrl=${encodeURIComponent(next)}`)
    } catch {
      setError(tr('Le compte n’a pas pu être créé. Vérifiez votre connexion et réessayez.'))
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 className="auth-title font-display">{tr('Créer votre compte')}</h1>
      <p className="mt-2 text-as-muted">
        {tr('Déjà un compte ?')}{' '}
        <Link href={callbackUrl ? `/signin?callbackUrl=${encodeURIComponent(next)}` : '/signin'} className="font-semibold text-as-amber underline underline-offset-4">{tr('Se connecter')}</Link>
      </p>
      {photoWaiting && (
        <p role="status" className="mt-4 flex items-start gap-2 rounded-card border border-as-line bg-as-surface px-4 py-3 text-sm leading-relaxed text-as-ink">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-as-amber" strokeWidth={2.5} aria-hidden="true" />
          {tr('Votre photo est prête : créez votre compte pour voir le rendu.')}
        </p>
      )}
      {chosenPlan && (
        <p className="mt-4 rounded-card bg-as-surface px-4 py-3 text-sm leading-relaxed text-as-ink">
          {tr('Vous avez choisi l’offre')} <strong className="text-as-ink">{chosenPlan}</strong>. {tr('Créez votre compte et confirmez votre email : vous l’activerez ensuite depuis la page Facturation de votre espace.')}
        </p>
      )}

      <div className="mt-8">
        <GoogleSignInSection
          label={tr('S\'inscrire avec Google')}
          callbackUrl={next}
          // The number is asked by PhoneGate, right after Google.
          note={<p className="mt-2 text-center text-sm text-as-muted">{tr('Sans e-mail de confirmation.')} {tr('Nous vous demanderons juste un numéro de téléphone.')}</p>}
        />
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field id="signup-name" label={tr('Nom complet')} icon={User}>
          <input id="signup-name" type="text" required autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder={tr('Thomas Bernard')} className="auth-input" />
        </Field>
        <Field id="signup-company" label={tr('Nom du garage ou de la concession')} hint={tr('facultatif')} icon={Building2}>
          <input id="signup-company" type="text" autoComplete="organization" value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder={tr('Garage Bernard')} className="auth-input" />
        </Field>
        <Field id="signup-email" label={tr('Email')} icon={Mail}>
          <input id="signup-email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={tr('vous@garage.fr')} className="auth-input" />
        </Field>
        <Field id="signup-phone" label={tr('Téléphone')} icon={Phone}>
          <input
            id="signup-phone"
            type="tel"
            required
            autoComplete="tel"
            inputMode="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            onBlur={() => setPhoneTouched(true)}
            placeholder={tr('06 12 34 56 78')}
            aria-invalid={phoneTouched && !!phone.trim() && !phoneOk}
            aria-describedby="signup-phone-status"
            className="auth-input"
          />
        </Field>
        {phoneTouched && phone.trim() && !phoneOk && (
          <p id="signup-phone-status" className="-mt-2 text-sm text-[#8A2A1C]">{tr('Numéro de téléphone invalide.')}</p>
        )}
        <Field id="signup-password" label={tr('Mot de passe')} hint={tr('8 caractères, dont une lettre et un chiffre')} >
          <PasswordInput
            id="signup-password"
            required
            autoComplete="new-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            aria-describedby="signup-password-status"
          />
        </Field>
        <p id="signup-password-status" aria-live="polite" className="-mt-2 min-h-[1.25rem] text-sm">
          {pwdError && <span className="text-[#8A2A1C]">{tr(pwdError)}</span>}
          {!pwdError && password.length >= 8 && (
            <span className="inline-flex items-center gap-1 text-[#2F6B3A]"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /> {tr('Mot de passe valide')}</span>
          )}
        </p>

        {error && <p role="alert" className="rounded-card border border-[#E9B7B0] bg-[#FDF1EF] px-4 py-3 text-sm text-[#8A2A1C]">{error}</p>}

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" /> {tr('Création du compte…')}</> : tr('Créer mon compte gratuit')}
        </button>

        <p className="text-center text-sm leading-relaxed text-as-muted">
          {tr('En créant un compte, vous acceptez les')}{' '}
          <Link href={writtenPath('/legal/terms', tr.locale)} className="underline underline-offset-2 hover:text-as-ink">{tr('conditions générales')}</Link> {tr('et la')}{' '}
          <Link href={writtenPath('/legal/privacy', tr.locale)} className="underline underline-offset-2 hover:text-as-ink">{tr('politique de confidentialité')}</Link>.
        </p>
      </form>

      <ul className="mt-8 flex flex-col gap-2 border-t border-as-line pt-6 text-sm text-as-muted">
        {benefits.map(b => (
          <li key={b} className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-as-amber" strokeWidth={2.5} aria-hidden="true" />
            {b}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Field({ id, label, hint, icon: Icon, children }: { id: string; label: string; hint?: string; icon?: typeof Mail; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="auth-label">
        {label}
        {hint && <span className="ml-1.5 font-normal text-as-muted">({hint})</span>}
      </label>
      <div className="relative mt-1.5">
        {Icon && <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-as-muted" strokeWidth={1.75} aria-hidden="true" />}
        {children}
      </div>
    </div>
  )
}

export default function SignUpPage() {
  return (
    <Suspense fallback={null}>
      <SignUpForm />
    </Suspense>
  )
}
