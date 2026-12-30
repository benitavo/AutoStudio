'use client'

import { useRef, useState } from 'react'
import { Mail, X, Loader2, RefreshCw } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import { useDialog } from '@/lib/use-dialog'

// Shown whenever an unverified account clicks something past its one free action (a 2nd
// generation, a retouch, a marketing-kit export — each of those routes returns
// `email_not_verified`). Mirrors InsufficientCreditsModal's visual language so both
// "you're blocked" moments feel like the same product, just a different reason why.
export function VerifyEmailModal({ onClose }: { onClose: () => void }) {
  const tr = useTr()
  const [sending, setSending] = useState(false)
  const [sent, setSent]       = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const dialog = useRef<HTMLDivElement>(null)
  useDialog(dialog, onClose)

  const resend = async () => {
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/resend-verification', { method: 'POST' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(tr(d.error ?? 'Erreur inconnue'))
      } else {
        setSent(true)
      }
    } catch {
      setError(tr('Erreur inconnue'))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-charcoal/30 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="verify-email-title" className="bg-white border border-amber-100 rounded-card w-full max-w-sm p-6 pointer-events-auto shadow-card text-center relative">
          <button
            onClick={onClose}
            className="absolute top-1.5 right-1.5 grid h-11 w-11 place-items-center rounded-card hover:bg-as-cream text-as-muted"
            aria-label={tr('Fermer')}
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mb-4">
            <Mail className="w-6 h-6 text-amber-500" strokeWidth={1.75} />
          </div>
          <h3 id="verify-email-title" className="font-display font-semibold text-lg text-as-ink mb-2">{tr('Vérifiez votre e-mail pour continuer')}</h3>
          <p role="status" className="text-sm text-as-muted mb-6">
            {sent
              ? tr('E-mail envoyé — pensez à vérifier vos spams.')
              : tr('Vous avez utilisé votre premier rendu gratuit. Vérifiez votre adresse pour continuer à générer, retoucher, ou créer du contenu marketing.')}
          </p>
          <div className="flex flex-col gap-2">
            {!sent && (
              <button
                onClick={resend}
                disabled={sending}
                className="inline-flex items-center justify-center gap-2 rounded-card bg-as-action hover:bg-as-action-hover disabled:opacity-60 text-as-ink px-4 py-2.5 text-sm font-semibold transition-colors"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}{tr('Renvoyer l\'e-mail de vérification')}</button>
            )}
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <button onClick={onClose} className="text-sm text-as-muted hover:text-as-ink min-h-11">{tr('Fermer')}</button>
          </div>
        </div>
      </div>
    </>
  )
}
