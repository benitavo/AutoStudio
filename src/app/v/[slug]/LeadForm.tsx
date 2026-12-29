'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { FIELD, LABEL } from '@/components/app/CarFields'
import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'

/** « Je veux l'essayer »: a name and one way to answer are enough. */
export function LeadForm({ slug, dealer }: { slug: string; dealer: string | null }) {
  const tr = useTr()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (state === 'sending') return
    const form = new FormData(e.currentTarget)
    setState('sending')
    setError(null)
    try {
      const res = await fetch(`/api/v/${slug}/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form)) })
      if (res.ok) { setState('sent'); return }
      const data = await res.json().catch(() => null)
      setError(tr(data?.error ?? 'Une erreur est survenue. Réessayez.'))
    } catch {
      setError(tr('Connexion au serveur impossible. Réessayez.'))
    }
    setState('idle')
  }
  if (state === 'sent') return <div role="status"><p className="font-display text-xl font-semibold">{tr('Message envoyé')}</p><p className="mt-1.5 text-as-muted">{tr('Le vendeur a vos coordonnées et vous répondra directement.')}</p></div>
  return (
    <form onSubmit={send} className="space-y-3">
      <h2 className="font-display text-xl font-semibold">{tr('Demander un essai')}</h2>
      <div><label htmlFor="lead-name" className={LABEL}>{tr('Votre nom')}</label><input id="lead-name" name="name" required maxLength={80} autoComplete="name" className={FIELD} /></div>
      <div><label htmlFor="lead-phone" className={LABEL}>{tr('Téléphone')}</label><input id="lead-phone" name="phone" type="tel" maxLength={25} autoComplete="tel" className={FIELD} /></div>
      <div><label htmlFor="lead-email" className={LABEL}>{tr('E-mail')}</label><input id="lead-email" name="email" type="email" maxLength={254} autoComplete="email" className={FIELD} /></div>
      <div><label htmlFor="lead-message" className={LABEL}>{tr('Quand souhaitez-vous venir ?')}</label><textarea id="lead-message" name="message" rows={3} maxLength={1500} className={cn(FIELD, 'h-auto py-2.5')} /></div>
      {/* Left empty by people, filled in by robots. */}
      <div aria-hidden="true" className="absolute -left-[9999px]"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={state === 'sending'} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-as-action px-5 text-base font-semibold hover:bg-as-action-hover disabled:opacity-60">{state === 'sending' && <Loader2 className="h-5 w-5 animate-spin" />}{tr('Envoyer ma demande')}</button>
      <p className="text-xs leading-relaxed text-as-muted">{tr('Vos coordonnées sont transmises à {0} pour répondre à cette demande, et effacées au bout de 12 mois au plus tard.', [dealer ?? tr('ce vendeur')])}</p>
    </form>
  )
}
