'use client'

import { useRef, useState } from 'react'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { cn } from '@/lib/utils'
import { useDialog } from '@/lib/use-dialog'

/** Stripe's words for why (api/billing/cancel, REASONS). */
const REASONS = [
  { id: 'too_expensive', label: trKey('C’est trop cher') },
  { id: 'unused', label: trKey('Je ne m’en sers pas assez') },
  { id: 'low_quality', label: trKey('Les rendus ne me conviennent pas') },
  { id: 'missing_features', label: trKey('Il manque une fonction') },
  { id: 'too_complex', label: trKey('C’est trop compliqué') },
  { id: 'switched_service', label: trKey('J’utilise un autre outil') },
  { id: 'other', label: trKey('Autre raison') },
]

/** The end of the subscription, said plainly: what stops, when, what stays. Leaving is as easy as staying. */
export function CancelDialog({ endsOn, loading, error, onClose, onSmaller, onConfirm }: {
  /** The end of the period already paid. */
  endsOn: string | null
  loading: boolean
  error: string | null
  onClose: () => void
  onSmaller: () => void
  onConfirm: (reason?: string) => void
}) {
  const tr = useTr()
  const [reason, setReason] = useState('')
  const dialog = useRef<HTMLDivElement>(null)
  useDialog(dialog, onClose)
  const button = 'min-h-11 flex-1 rounded-card border border-as-ink px-4 text-sm font-semibold text-as-ink hover:bg-as-cream disabled:opacity-60'

  return (
    <>
      <div className="fixed inset-0 z-40 bg-charcoal/30 backdrop-blur-sm" onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="cancel-title" className="pointer-events-auto max-h-full w-full max-w-md overflow-y-auto rounded-card border border-as-line bg-white p-6">
          <h2 id="cancel-title" className="font-display text-xl font-bold text-as-ink">{tr('Annuler votre abonnement')}</h2>
          <p className="mt-3 text-[15px] text-as-ink">{endsOn ? tr('Il s’arrêtera le {0}. D’ici là, rien ne change.', [endsOn]) : tr('Il s’arrêtera à la fin de la période payée. D’ici là, rien ne change.')}</p>
          <p className="mt-2 text-[15px] text-as-muted">{tr('Vos crédits achetés restent à vous. Les crédits mensuels non utilisés s’arrêtent à cette date.')}</p>
          <p className="mt-2 text-[15px] text-as-muted">{tr('Besoin de moins ?')}{' '}<button type="button" onClick={onSmaller} className="min-h-11 font-semibold text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Voir les formules plus petites')}</button></p>
          <fieldset className="mt-3">
            <legend className="text-sm font-semibold text-as-ink">{tr('Pourquoi partez-vous ? (facultatif)')}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {REASONS.map(r => (
                // A checkbox rather than a radio: a second touch takes the answer back.
                <label key={r.id} className={cn('flex min-h-11 cursor-pointer items-center rounded-card border px-3 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', reason === r.id ? 'border-as-ink bg-as-cream font-semibold' : 'border-as-line hover:border-as-ink')}>
                  <input type="checkbox" checked={reason === r.id} onChange={e => setReason(e.target.checked ? r.id : '')} className="sr-only" />{tr(r.label)}
                </label>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => onConfirm(reason || undefined)} disabled={loading} className={button}>{loading ? tr('Annulation…') : tr('Confirmer l’annulation')}</button>
            <button type="button" onClick={onClose} disabled={loading} className={button}>{tr('Garder mon abonnement')}</button>
          </div>
        </div>
      </div>
    </>
  )
}
