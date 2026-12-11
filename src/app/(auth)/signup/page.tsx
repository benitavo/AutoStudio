'use client'

import { useState, useEffect, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Mail, User, Building2, KeyRound, ArrowRight, Check, Loader2, Phone } from 'lucide-react'
import { signIn } from 'next-auth/react'
import { cn } from '@/lib/utils'
import { trackEvent } from '@/lib/meta'
import { GoogleSignInSection } from '@/components/auth/GoogleSignIn'
import { useTr } from '@/i18n/tr'
import { normalizePhone } from '@/lib/phone'

function validatePassword(pwd: string): string | null {
  if (pwd.length < 8)        return 'Le mot de passe doit contenir au moins 8 caractères.'
  if (pwd.length > 200)      return 'Le mot de passe est trop long.'
  if (!/[A-Za-z]/.test(pwd)) return 'Le mot de passe doit contenir au moins une lettre.'
  if (!/\d/.test(pwd))       return 'Le mot de passe doit contenir au moins un chiffre.'
  return null
}

export default function SignUpPage() {
  const tr = useTr()
  const router = useRouter()
  const [name, setName]         = useState('')
  const [companyName, setCompanyName] = useState('')
  const [email, setEmail]       = useState('')
  const [phone, setPhone]       = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const [freeCredits, setFreeCredits] = useState<number | null>(null)

  useEffect(() => {
    fetch('/api/pricing')
      .then(r => r.json())
      .then(d => setFreeCredits(d.plans?.find((p: { id: string }) => p.id === 'FREE')?.credits ?? null))
      .catch(() => {})
  }, [])

  const benefits = [
    freeCredits
      ? tr('{0} crédit{1} offert{2} chaque mois, sans carte bancaire', [freeCredits, freeCredits === 1 ? '' : 's', freeCredits === 1 ? '' : 's'])
      : tr('Crédits gratuits chaque mois, sans carte bancaire'),
    tr('Résiliation à tout moment'),
    tr('Conforme RGPD · Données hébergées en France'),
  ]

  const pwdError = password.length > 0 ? validatePassword(password) : null
  const phoneOk  = !!normalizePhone(phone)
  const valid    = name.trim().length > 1 && /\S+@\S+\.\S+/.test(email) && phoneOk && !validatePassword(password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/register', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name: name.trim(), companyName: companyName.trim() || undefined, phone }),
      })
      const body = await res.json()
      if (!res.ok) {
        setError(tr(body.error ?? 'Impossible de créer le compte.'))
        setLoading(false)
        return
      }

      // Fires here — after the server has actually created the account — not on the
      // button click above, so a validation failure or duplicate-email rejection never
      // counts as a registration.
      trackEvent('CompleteRegistration', { email })

      const signInResult = await signIn('credentials', { email, password, redirect: false })
      if (signInResult?.error) {
        setError(tr('Compte créé — veuillez vous connecter.'))
        setLoading(false)
        router.push('/signin')
        return
      }

      router.push('/check-email')
      router.refresh()
    } catch {
      setError(tr('Une erreur est survenue. Veuillez réessayer.'))
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="mb-7">
        <div className="text-xs font-semibold tracking-[0.16em] uppercase text-accent-500 mb-2">{tr('Essai gratuit')}</div>
        <h1 className="font-display font-bold tracking-tight text-3xl xl:text-4xl leading-[1.1] text-charcoal">{tr('Créer votre compte.')}</h1>
        <p className="text-charcoal/50 mt-2 text-[15px]">{tr('Déjà membre ?')}{' '}
          <Link href="/signin" className="text-accent-500 hover:text-accent-600 font-medium">{tr('Se connecter')}</Link>
        </p>
      </div>

      <GoogleSignInSection
        label={tr('S\'inscrire avec Google')}
        note={
          <p className="text-[11.5px] text-charcoal/45 text-center mt-2">{tr('Accès immédiat à votre espace — aucune vérification d\'e-mail nécessaire.')}</p>
        }
      />

      <form onSubmit={submit} className="space-y-4">
        <Field label={tr('Nom complet')} icon={User}>
          <input type="text" required autoComplete="name" value={name}
            onChange={e => setName(e.target.value)} placeholder={tr('Thomas Bernard')} className="auth-input" />
        </Field>

        <Field label={tr('Nom de l\'entreprise (optionnel)')} icon={Building2}>
          <input type="text" autoComplete="organization" value={companyName}
            onChange={e => setCompanyName(e.target.value)} placeholder={tr('Concession Bernard')} className="auth-input" />
        </Field>

        <Field label={tr('Email')} icon={Mail}>
          <input type="email" required autoComplete="email" value={email}
            onChange={e => setEmail(e.target.value)} placeholder={tr('vous@exemple.fr')} className="auth-input" />
        </Field>

        <div>
          <Field label={tr('Téléphone')} icon={Phone}>
            <input type="tel" required autoComplete="tel" inputMode="tel" value={phone}
              onChange={e => setPhone(e.target.value)} onBlur={() => setPhoneTouched(true)}
              placeholder={tr('06 12 34 56 78')} className="auth-input" aria-invalid={phoneTouched && !!phone.trim() && !phoneOk} />
          </Field>
          {phoneTouched && phone.trim() && !phoneOk && <p className="mt-1.5 text-xs text-rose-500">{tr('Numéro de téléphone invalide.')}</p>}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold tracking-widest uppercase text-charcoal/50">{tr('Mot de passe')}</label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-charcoal/35 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
            <input type="password" required autoComplete="new-password" value={password}
              onChange={e => setPassword(e.target.value)} placeholder={tr('8 caractères minimum')} className="auth-input" />
          </div>
          {pwdError && <p className="text-xs text-rose-500">{tr(pwdError)}</p>}
          {!pwdError && password.length >= 8 && (
            <p className="text-xs text-accent-600 flex items-center gap-1">
              <Check className="w-3 h-3" strokeWidth={3} />{' '}{tr('Parfait')}</p>
          )}
        </div>

        {error && <p className="text-sm text-rose-500">{error}</p>}

        <button type="submit" disabled={loading || !valid}
          className={cn(
            'w-full rounded-xl border border-charcoal/[0.14] hover:border-charcoal/[0.28] hover:bg-charcoal/[0.02] disabled:opacity-60 disabled:cursor-not-allowed text-charcoal/85 px-4 py-2.5 text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 mt-2',
          )}>
          {loading
            ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            : <><span>{tr('Créer mon compte')}</span><ArrowRight className="w-4 h-4" strokeWidth={2.5} /></>
          }
        </button>

        <p className="text-xs text-charcoal/40 text-center leading-relaxed">{tr('En créant un compte, vous acceptez nos')}{' '}
          <Link href="/legal/terms" className="text-charcoal/60 underline-offset-2 hover:underline">{tr('CGU')}</Link>
          {' '}{tr('et notre')}{' '}
          <Link href="/legal/privacy" className="text-charcoal/60 underline-offset-2 hover:underline">{tr('Politique de confidentialité')}</Link>.
        </p>
      </form>

      <ul className="mt-8 pt-6 border-t border-charcoal/[0.07] space-y-2">
        {benefits.map(b => (
          <li key={b} className="flex items-center gap-2 text-xs text-charcoal/55">
            <Check className="w-3.5 h-3.5 text-accent-500 flex-shrink-0" strokeWidth={2.5} />
            {b}
          </li>
        ))}
      </ul>

      <style jsx global>{`
        .auth-input {
          width: 100%;
          background: #F3FAF0;
          border: 1px solid rgba(13, 31, 17, 0.10);
          border-radius: 0.75rem;
          padding: 0.625rem 0.75rem 0.625rem 2.25rem;
          font-size: 1rem; /* 16px minimum — below this, iOS Safari zooms the viewport on focus */
          color: #0D1F11;
          transition: border-color 0.15s, background 0.15s;
        }
        .auth-input::placeholder { color: rgba(13, 31, 17, 0.30); }
        .auth-input:focus {
          outline: none;
          border-color: rgba(82, 183, 136, 0.50);
          background: #FFFFFF;
        }
      `}</style>
    </div>
  )
}

function Field({ label, icon: Icon, children }: { label: string; icon: typeof Mail; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold tracking-widest uppercase text-charcoal/50">{label}</label>
      <div className="relative">
        <Icon className="w-4 h-4 text-charcoal/35 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
        {children}
      </div>
    </div>
  )
}
