'use client'

import { useState, useEffect, useCallback } from 'react'
import { ShieldAlert, Loader2, Users, Sparkles, ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GoogleIcon } from '@/components/GoogleIcon'

interface UserRow {
  id: string
  email: string
  name: string | null
  phone: string | null
  createdAt: string
  emailVerified: boolean
  provider: string
  plan: string | null
  creditsRemaining: number | null
  photosCreated: number
}

interface Summary {
  totalUsers: number
  activated: number
  totalPhotos: number
}

type LoadState = 'loading' | 'forbidden' | 'ready' | 'error'

export default function AdminUsersPage() {
  const [state, setState] = useState<LoadState>('loading')
  const [users, setUsers] = useState<UserRow[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)

  const load = useCallback(() => {
    fetch('/api/admin/users')
      .then(async r => {
        if (r.status === 403) { setState('forbidden'); return }
        if (!r.ok) { setState('error'); return }
        const d = await r.json()
        setUsers(d.users)
        setSummary(d.summary)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  useEffect(() => { load() }, [load])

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

  if (state === 'error' || !summary) {
    return <div className="p-10 text-center text-sm text-rose-500">Impossible de charger les utilisateurs.</div>
  }

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="px-6 lg:px-10 py-8 lg:py-10 max-w-[1200px]">
          <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-as-amber mb-2">
            Administration
          </div>
          <h1 className="font-display font-bold tracking-tight text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">
            Inscriptions &amp; crédits
          </h1>
          <p className="text-as-muted mt-2 text-[15px]">
            Tous les comptes, triés du plus récent au plus ancien.
          </p>
        </div>
      </section>

      <section className="px-6 lg:px-10 py-8 max-w-[1200px] space-y-8">

        {/* Summary */}
        <div className="grid sm:grid-cols-3 gap-4">
          <SummaryCard icon={Users} label="Inscrits" value={summary.totalUsers} />
          <SummaryCard icon={Sparkles} label="Ont généré au moins 1 rendu" value={summary.activated} sub={`${summary.totalUsers ? Math.round((summary.activated / summary.totalUsers) * 100) : 0}% des inscrits`} />
          <SummaryCard icon={ImageIcon} label="Rendus créés au total" value={summary.totalPhotos} />
        </div>

        {/* Table */}
        <div className="rounded-2xl border border-as-line bg-white shadow-sm overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-as-line text-left text-xs uppercase tracking-wide text-as-muted">
                <th className="px-4 py-3 font-semibold">Inscrit le</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Nom</th>
                <th className="px-4 py-3 font-semibold">Connexion</th>
                <th className="px-4 py-3 font-semibold">Plan</th>
                <th className="px-4 py-3 font-semibold">Crédits restants</th>
                <th className="px-4 py-3 font-semibold">Rendus créés</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id} className="border-b border-as-line last:border-0 hover:bg-accent-50/40 transition-colors">
                  <td className="px-4 py-3 text-as-muted whitespace-nowrap tabular-nums">
                    {new Date(u.createdAt).toLocaleDateString('fr-FR')}
                  </td>
                  <td className="px-4 py-3 text-as-muted">{u.email}</td>
                  <td className="px-4 py-3 text-as-muted">
                    {u.name ?? '—'}
                    {u.phone && <a href={`tel:${u.phone}`} className="block text-xs text-charcoal/45 tabular-nums hover:underline">{u.phone}</a>}
                  </td>
                  <td className="px-4 py-3">
                    {u.provider === 'google' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-as-muted">
                        <GoogleIcon className="w-3.5 h-3.5" /> Google
                      </span>
                    ) : (
                      <span className="text-xs text-as-muted">Email</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-as-muted">{u.plan ?? '—'}</td>
                  <td className="px-4 py-3 tabular-nums text-as-muted">{u.creditsRemaining ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums',
                      u.photosCreated > 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-charcoal/[0.04] text-as-muted border border-charcoal/[0.08]',
                    )}>
                      {u.photosCreated}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, sub }: { icon: typeof Users; label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-as-line bg-white px-5 py-4 flex items-center gap-4 shadow-sm">
      <div className="w-10 h-10 rounded-xl bg-as-cream border border-as-line flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5 text-as-amber" strokeWidth={1.75} />
      </div>
      <div>
        <p className="text-2xl font-display font-bold text-as-ink tabular-nums leading-none">{value.toLocaleString('fr-FR')}</p>
        <p className="text-xs text-as-muted mt-1">{label}</p>
        {sub && <p className="text-[11px] text-as-amber font-medium mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}
