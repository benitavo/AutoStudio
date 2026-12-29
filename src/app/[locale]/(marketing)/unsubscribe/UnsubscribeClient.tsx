'use client'

import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { useTr } from '@/i18n/tr'

type State = 'working' | 'unsubscribed' | 'resubscribed' | 'invalid' | 'error'

async function callUnsubscribe(u: string, t: string, action: 'unsubscribe' | 'resubscribe'): Promise<State> {
  try {
    const res = await fetch('/api/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ u, t, action }),
    })
    if (res.status === 400) return 'invalid'
    if (!res.ok) return 'error'
    return action === 'resubscribe' ? 'resubscribed' : 'unsubscribed'
  } catch {
    return 'error'
  }
}

// Opting out happens as soon as the page opens — one click from the email, as it should be.
// It runs here in the browser rather than on the server render because mail security scanners
// fetch every link in an email without executing scripts: this way only a real visit counts.
export function UnsubscribeClient({ contactEmail }: { contactEmail: string }) {
  const tr = useTr()
  const params = useSearchParams()
  const u = params.get('u') ?? ''
  const t = params.get('t') ?? ''
  const [state, setState] = useState<State>(u && t ? 'working' : 'invalid')
  const [busy, setBusy] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (!u || !t || started.current) return
    started.current = true
    callUnsubscribe(u, t, 'unsubscribe').then(setState)
  }, [u, t])

  async function toggle(action: 'unsubscribe' | 'resubscribe') {
    setBusy(true)
    setState(await callUnsubscribe(u, t, action))
    setBusy(false)
  }

  return (
    <div className="w-full max-w-md rounded-card border border-as-line bg-as-surface p-8 text-center">
      {state === 'working' && (
        <>
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-as-amber" />
          <p className="mt-4 text-as-muted">{tr('Désinscription en cours…')}</p>
        </>
      )}

      {state === 'unsubscribed' && (
        <>
          <CheckCircle className="mx-auto h-9 w-9 text-as-amber" strokeWidth={1.75} />
          <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1] text-as-ink">{tr('C’est fait')}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-as-muted">
            {tr('Vous ne recevrez plus nos emails de conseils et de relance. Les emails liés à votre compte (reçus, mot de passe) continuent d’arriver.')}
          </p>
          <button
            onClick={() => toggle('resubscribe')}
            disabled={busy}
            className="mt-6 text-sm font-medium text-as-amber underline hover:text-as-amber disabled:opacity-50"
          >
            {busy ? tr('Un instant…') : tr('Annuler, je veux continuer à les recevoir')}
          </button>
        </>
      )}

      {state === 'resubscribed' && (
        <>
          <CheckCircle className="mx-auto h-9 w-9 text-as-amber" strokeWidth={1.75} />
          <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1] text-as-ink">{tr('Vous êtes réinscrit')}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-as-muted">
            {tr('Vous recevrez de nouveau nos emails de conseils et de relance.')}
          </p>
          <button
            onClick={() => toggle('unsubscribe')}
            disabled={busy}
            className="mt-6 text-sm font-medium text-as-muted underline hover:text-as-muted disabled:opacity-50"
          >
            {busy ? tr('Un instant…') : tr('Me désinscrire')}
          </button>
        </>
      )}

      {(state === 'invalid' || state === 'error') && (
        <>
          <AlertCircle className="mx-auto h-9 w-9 text-as-amber" strokeWidth={1.75} />
          <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1] text-as-ink">
            {state === 'invalid' ? tr('Lien invalide') : tr('Une erreur est survenue')}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-as-muted">
            {state === 'invalid'
              ? tr('Ce lien de désinscription est incomplet ou abîmé. Écrivez-nous et nous vous désinscrirons à la main :')
              : tr('La désinscription n’a pas pu être enregistrée. Réessayez, ou écrivez-nous :')}
            {' '}
            <a href={`mailto:${contactEmail}?subject=${encodeURIComponent('Désinscription')}`} className="text-as-amber underline">
              {contactEmail}
            </a>
          </p>
          {state === 'error' && (
            <button
              onClick={() => toggle('unsubscribe')}
              disabled={busy}
              className="btn btn-primary mt-6 disabled:opacity-50"
            >
              {busy ? tr('Un instant…') : tr('Réessayer')}
            </button>
          )}
        </>
      )}
    </div>
  )
}
