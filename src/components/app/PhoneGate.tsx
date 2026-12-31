'use client'

// Asked once, before anything else in the app, of an account made without the sign-up form (Google
// gives no phone number). The form already asks it of everyone else. See src/lib/phone.ts.
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, LogOut, Phone } from 'lucide-react'
import { normalizePhone } from '@/lib/phone'
import { Logo } from '@/components/Logo'
import { useSignOut } from '@/components/app/account'
import { LanguageSelect } from '@/components/LanguageSelect'
import { useTr } from '@/i18n/tr'

export function PhoneGate() {
  const tr = useTr()
  const router = useRouter()
  const signOut = useSignOut()
  const [phone, setPhone] = useState('')
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ok = !!normalizePhone(phone)
  const shownError = error ?? (touched && phone.trim() && !ok ? tr('Numéro de téléphone invalide.') : null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    // The button stays active: a click says what is missing.
    if (!ok) { setError(tr('Indiquez un numéro de téléphone valide.')); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/me/phone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error)
      // The layout reads the number again and opens the app where the person was going.
      router.refresh()
    } catch (err) {
      setError(tr((err instanceof Error && err.message.endsWith('.') && err.message) || 'Une erreur est survenue. Veuillez réessayer.'))
      setSaving(false)
    }
  }

  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-as-cream px-6 py-20 text-as-ink">
      <LanguageSelect className="absolute right-3 top-3" />
      <div className="w-full max-w-md">
        <Logo className="h-10" />
        <h1 className="auth-title mt-8 font-display">{tr('Votre numéro de téléphone')}</h1>
        <p className="mt-2 text-as-muted">{tr('Pour vous aider à démarrer si besoin. Une seule fois, puis place à vos photos.')}</p>
        <form onSubmit={submit} noValidate className="mt-8">
          <label htmlFor="phone-gate" className="auth-label">{tr('Téléphone')}</label>
          <div className="relative mt-1.5">
            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-as-muted" strokeWidth={1.75} aria-hidden="true" />
            <input
              id="phone-gate" type="tel" required autoComplete="tel" inputMode="tel" autoFocus value={phone}
              onChange={e => { setPhone(e.target.value); setError(null) }} onBlur={() => setTouched(true)}
              placeholder={tr('06 12 34 56 78')} aria-invalid={!!shownError} aria-describedby={shownError ? 'phone-gate-error' : undefined}
              className="auth-input"
            />
          </div>
          {shownError && <p id="phone-gate-error" role="alert" className="mt-2 text-sm text-[#8A2A1C]">{shownError}</p>}
          <button type="submit" disabled={saving} className="btn btn-primary btn-lg mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" /> {tr('Enregistrement…')}</> : <><span>{tr('Continuer')}</span><ArrowRight className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /></>}
          </button>
        </form>
        {/* Signed in with the wrong Google account: without this there was no way out of this screen. */}
        <button type="button" onClick={signOut} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm text-as-muted underline-offset-4 hover:text-as-ink hover:underline">
          <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />{tr('Se déconnecter')}
        </button>
      </div>
    </main>
  )
}
