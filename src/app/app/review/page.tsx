'use client'

import { useEffect, useState } from 'react'
import { Star, Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

export default function ReviewPage() {
  const tr = useTr()
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [loading, setLoading]         = useState(true)

  const [stars, setStars]             = useState(0) // chosen by the customer: five by default would lean every rating
  const [quote, setQuote]             = useState('')
  const [displayName, setDisplayName] = useState('')
  const [role, setRole]               = useState('')
  const [location, setLocation]       = useState('')
  const [company, setCompany]         = useState('')
  const [result, setResult]           = useState('')
  const [consent, setConsent]         = useState(false)

  const [saving, setSaving] = useState(false)
  const [saved, setSaved]   = useState(false)
  const [error, setError]   = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(d => {
        setWorkspaceId(d.workspaceId ?? null)
        if (d.name) setDisplayName(d.name)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const valid = stars > 0 && quote.trim().length > 0 && displayName.trim().length > 0 && consent && !!workspaceId

  async function submit() {
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, quote, stars, displayName, role, location, company, result, locale: tr.locale }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(tr(data.error ?? 'Erreur inconnue'))
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Erreur inconnue'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="pb-24 lg:pb-12 flex items-center justify-center py-24">
        <Loader2 className="w-5 h-5 text-as-amber animate-spin" />
      </div>
    )
  }

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      <section className="border-b border-as-line">
        <div className="px-6 lg:px-10 py-8 max-w-[700px]">
          <h1 className="font-display font-bold text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">{tr('Racontez votre expérience.')}</h1>
          <p className="text-as-muted mt-2 text-[15px]">{tr('Deux minutes suffisent. Avec votre accord, votre témoignage peut être affiché publiquement sur le site VirtuAuto.')}</p>
        </div>
      </section>

      <div className="px-6 lg:px-10 py-8 max-w-[700px] space-y-6">
        {saved ? (
          <div role="status" className="rounded-card border border-as-line bg-white p-8 text-center">
            <Check className="w-10 h-10 text-as-amber mx-auto mb-3" strokeWidth={1.75} />
            <h2 className="font-display font-semibold text-lg text-as-ink mb-1">{tr('Merci !')}</h2>
            <p className="text-as-muted text-sm">{tr('Votre avis a été transmis et sera examiné avant une éventuelle publication.')}</p>
          </div>
        ) : (
          <>
            <div className="rounded-card border border-as-line bg-white shadow-sm p-6">
              {/* Real radio buttons: the arrow keys choose, and a screen reader says « 4 étoiles ». */}
              <fieldset>
                <legend className="mb-2 font-display font-semibold text-base text-as-ink">{tr('Note')}</legend>
                <div className="-ml-2 flex items-center">
                  {[1, 2, 3, 4, 5].map(n => (
                    <label key={n} className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-card has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-as-ink">
                      <input type="radio" name="review-stars" value={n} checked={stars === n} onChange={() => setStars(n)} aria-label={tr('{0} étoile{1}', [n, n > 1 ? 's' : ''])} className="sr-only" />
                      <Star aria-hidden className={cn('w-7 h-7 transition-colors', n <= stars ? 'text-as-amber fill-accent-500' : 'text-as-muted/50')} />
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="rounded-card border border-as-line bg-white shadow-sm p-6">
              <label htmlFor="review-quote" className="mb-4 block font-display font-semibold text-base text-as-ink">{tr('Votre témoignage')}</label>
              <textarea
                id="review-quote"
                value={quote}
                onChange={e => setQuote(e.target.value)}
                maxLength={600}
                rows={5}
                placeholder={tr('Qu\'est-ce que VirtuAuto vous a apporté ?')}
                className="w-full bg-as-cream border border-as-line rounded-card px-4 py-3 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors resize-none"
              />
              <p className="text-xs text-as-muted mt-1.5 text-right">{quote.length}/600</p>
              <label htmlFor="review-result" className="mb-1.5 block text-sm font-semibold text-as-ink mt-3">{tr('Ce qui a changé pour vous (optionnel)')}</label>
              <input id="review-result" type="text" value={result} onChange={e => setResult(e.target.value)} maxLength={120}
                className="w-full bg-as-cream border border-as-line rounded-card px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors" />
            </div>

            <div className="rounded-card border border-as-line bg-white shadow-sm p-6 space-y-4">
              <h2 className="font-display font-semibold text-base text-as-ink">{tr('Comment vous présenter')}</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="review-name" className="mb-1.5 block text-sm font-semibold text-as-ink">{tr('Nom affiché')}</label>
                  <input id="review-name" type="text" value={displayName} onChange={e => setDisplayName(e.target.value)}
                    placeholder={tr('Thomas B.')}
                    className="w-full bg-as-cream border border-as-line rounded-card px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors" />
                </div>
                <div>
                  <label htmlFor="review-role" className="mb-1.5 block text-sm font-semibold text-as-ink">{tr('Métier (optionnel)')}</label>
                  <input id="review-role" type="text" value={role} onChange={e => setRole(e.target.value)}
                    placeholder={tr('Responsable commercial')}
                    className="w-full bg-as-cream border border-as-line rounded-card px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="review-company" className="mb-1.5 block text-sm font-semibold text-as-ink">{tr('Garage ou concession (optionnel)')}</label>
                  <input id="review-company" type="text" value={company} onChange={e => setCompany(e.target.value)} maxLength={80}
                    className="w-full bg-as-cream border border-as-line rounded-card px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors" />
                </div>
                <div>
                  <label htmlFor="review-city" className="mb-1.5 block text-sm font-semibold text-as-ink">{tr('Ville (optionnel)')}</label>
                  <input id="review-city" type="text" value={location} onChange={e => setLocation(e.target.value)} maxLength={80}
                    placeholder={tr('Lyon, 69')}
                    className="w-full bg-as-cream border border-as-line rounded-card px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors" />
                </div>
              </div>
            </div>

            <label htmlFor="review-consent" className="flex min-h-11 items-start gap-3 text-sm text-as-muted px-1">
              <input id="review-consent" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-accent-500" />{tr('J\'accepte que ce témoignage soit affiché publiquement sur le site VirtuAuto, après validation.')}</label>

            {error && (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-card px-4 py-3">{error}</p>
            )}

            <button
              onClick={submit}
              disabled={!valid || saving}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-card bg-as-action hover:bg-as-action-hover disabled:opacity-50 disabled:cursor-not-allowed text-as-ink font-semibold text-sm transition-all"
            >
              {saving ? <><Loader2 className="w-4 h-4 animate-spin" />{' '}{tr('Envoi…')}</> : tr('Envoyer mon avis')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
