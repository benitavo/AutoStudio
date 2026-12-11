'use client'

// Asked once, before anything else in the app, of an account made without the sign-up form (Google
// gives no phone number). The form already asks it of everyone else. See src/lib/phone.ts.
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, Phone } from 'lucide-react'
import { normalizePhone } from '@/lib/phone'
import { Logo } from '@/components/Logo'
import { LanguageSelect } from '@/components/LanguageSelect'
import { useTr } from '@/i18n/tr'

export function PhoneGate() {
  const tr = useTr()
  const router = useRouter()
  const [phone, setPhone] = useState('')
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ok = !!normalizePhone(phone)
  const shownError = error ?? (touched && phone.trim() && !ok ? tr('Numéro de téléphone invalide.') : null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!ok || saving) return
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
    <main className="relative min-h-[100dvh] flex flex-col items-center justify-center gap-8 px-5 py-10 bg-offwhite">
      <LanguageSelect className="absolute top-3 right-3" />
      <Logo className="h-6" />
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-charcoal/[0.08] bg-white p-6 shadow-sm">
        <h1 className="font-display text-2xl font-bold tracking-tight text-charcoal">{tr('Votre numéro de téléphone')}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-charcoal/60">{tr('Pour vous aider à démarrer si besoin. Une seule fois, puis place à vos photos.')}</p>
        <label htmlFor="phone-gate" className="mt-6 block text-xs font-semibold uppercase tracking-widest text-charcoal/50">{tr('Téléphone')}</label>
        <div className="relative mt-1.5">
          <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/50" strokeWidth={1.75} />
          <input
            id="phone-gate" type="tel" required autoComplete="tel" inputMode="tel" autoFocus value={phone}
            onChange={e => { setPhone(e.target.value); setError(null) }} onBlur={() => setTouched(true)}
            placeholder={tr('06 12 34 56 78')} aria-invalid={!!shownError}
            className="w-full rounded-xl border border-charcoal/10 bg-offwhite py-2.5 pl-9 pr-3 text-base text-charcoal placeholder:text-charcoal/30 focus:border-accent-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-100"
          />
        </div>
        {shownError && <p className="mt-1.5 text-[13px] text-rose-600">{shownError}</p>}
        <button type="submit" disabled={saving || !ok}
          className="mt-5 flex w-full h-12 items-center justify-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-6 font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} /> : <><span>{tr('Continuer')}</span><ArrowRight className="h-4 w-4" strokeWidth={2.5} /></>}
        </button>
      </form>
    </main>
  )
}
