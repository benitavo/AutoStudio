'use client'

import { useState, useEffect, useCallback } from 'react'
import { ShieldAlert, Loader2, Star, Check, X, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ReviewRow {
  id: string
  quote: string
  stars: number
  displayName: string
  role: string | null
  location: string | null
  company: string | null
  result: string | null
  approved: boolean
  createdAt: string
  email: string
}

type LoadState = 'loading' | 'forbidden' | 'ready' | 'error'

export default function AdminReviewsPage() {
  const [state, setState] = useState<LoadState>('loading')
  const [reviews, setReviews] = useState<ReviewRow[]>([])

  const load = useCallback(() => {
    fetch('/api/admin/reviews')
      .then(async r => {
        if (r.status === 403) { setState('forbidden'); return }
        if (!r.ok) { setState('error'); return }
        const d = await r.json()
        setReviews(d.reviews)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  useEffect(() => { load() }, [load])

  async function setApproved(id: string, approved: boolean) {
    setReviews(prev => prev.map(r => r.id === id ? { ...r, approved } : r))
    await fetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved }),
    }).catch(() => {})
  }

  async function remove(id: string) {
    setReviews(prev => prev.filter(r => r.id !== id))
    await fetch(`/api/admin/reviews/${id}`, { method: 'DELETE' }).catch(() => {})
  }

  if (state === 'loading') {
    return <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-as-amber" /></div>
  }

  if (state === 'forbidden') {
    return (
      <div className="p-10 flex flex-col items-center text-center gap-3 max-w-md mx-auto mt-16">
        <ShieldAlert className="w-8 h-8 text-rose-400" />
        <p className="font-display font-semibold text-as-ink">Accès réservé</p>
        <p className="text-sm text-as-muted">Cette page est réservée aux administrateurs.</p>
      </div>
    )
  }

  if (state === 'error') {
    return <div className="p-10 text-center text-sm text-rose-500">Impossible de charger les avis.</div>
  }

  const pending = reviews.filter(r => !r.approved)
  const approved = reviews.filter(r => r.approved)

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="px-6 lg:px-10 py-8 lg:py-10 max-w-[1000px]">
          <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-as-amber mb-2">Administration</div>
          <h1 className="font-display font-bold tracking-tight text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">Avis clients</h1>
          <p className="text-as-muted mt-2 text-[15px]">
            {pending.length} en attente · {approved.length} publié{approved.length > 1 ? 's' : ''}
          </p>
          <p className="text-as-muted mt-1 text-sm max-w-[60ch]">
            Publiez tout avis sincère, même critique, et ne supprimez que le hors sujet : la note du site est la moyenne des avis publiés. Elle s&apos;affiche à partir de 5 clients.
          </p>
        </div>
      </section>

      <section className="px-6 lg:px-10 py-8 max-w-[1000px] space-y-10">
        {reviews.length === 0 && (
          <p className="text-sm text-as-muted">Aucun avis pour l&apos;instant.</p>
        )}

        {pending.length > 0 && (
          <div>
            <h2 className="font-display font-semibold text-sm text-as-muted uppercase tracking-wide mb-3">En attente de validation</h2>
            <div className="space-y-3">
              {pending.map(r => <ReviewCard key={r.id} r={r} onApprove={() => setApproved(r.id, true)} onRemove={() => remove(r.id)} />)}
            </div>
          </div>
        )}

        {approved.length > 0 && (
          <div>
            <h2 className="font-display font-semibold text-sm text-as-muted uppercase tracking-wide mb-3">Publiés</h2>
            <div className="space-y-3">
              {approved.map(r => <ReviewCard key={r.id} r={r} onUnpublish={() => setApproved(r.id, false)} onRemove={() => remove(r.id)} />)}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

function ReviewCard({ r, onApprove, onUnpublish, onRemove }: {
  r: ReviewRow
  onApprove?: () => void
  onUnpublish?: () => void
  onRemove: () => void
}) {
  return (
    <div className={cn(
      'rounded-2xl border bg-white shadow-sm p-5',
      r.approved ? 'border-as-line' : 'border-as-line',
    )}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-1">
          {Array.from({ length: r.stars }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 text-as-amber fill-accent-500" />)}
        </div>
        <span className={cn(
          'text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border',
          r.approved ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200',
        )}>
          {r.approved ? 'Publié' : 'En attente'}
        </span>
      </div>
      {r.result && <p className="text-sm font-semibold text-as-ink mb-1">{r.result}</p>}
      <p className="text-sm text-as-muted leading-relaxed mb-3">&ldquo;{r.quote}&rdquo;</p>
      <div className="flex items-center justify-between gap-4">
        <div className="text-xs text-as-muted">
          <span className="font-semibold text-as-muted">{r.displayName}</span>
          {r.role && <> · {r.role}</>}
          {r.company && <> · {r.company}</>}
          {r.location && <> · {r.location}</>}
          <span className="block mt-0.5">{r.email} · {new Date(r.createdAt).toLocaleDateString('fr-FR')}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onApprove && (
            <button onClick={onApprove} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-as-action hover:bg-as-action-hover text-as-ink text-xs font-semibold transition-colors">
              <Check className="w-3.5 h-3.5" /> Publier
            </button>
          )}
          {onUnpublish && (
            <button onClick={onUnpublish} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-charcoal/[0.12] hover:border-charcoal/[0.25] text-as-muted text-xs font-semibold transition-colors">
              <X className="w-3.5 h-3.5" /> Dépublier
            </button>
          )}
          <button onClick={onRemove} aria-label="Supprimer" className="p-1.5 rounded-lg text-as-muted hover:text-rose-500 hover:bg-rose-50 transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
