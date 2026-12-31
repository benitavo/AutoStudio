'use client'

import { useState, useEffect, useCallback } from 'react'
import { Save, Plus, ShieldAlert, Loader2, Check } from 'lucide-react'
import { cn } from '@/lib/utils'

interface PricingConfig {
  id: string
  freeCredits: number
  essentialPrice: number
  essentialCredits: number
  proPrice: number
  proCredits: number
  businessPrice: number
  businessCredits: number
  essentialYearlyPrice: number
  proYearlyPrice: number
  businessYearlyPrice: number
  miniCredits: number
  miniYearlyPrice: number
  pack1Price: number
  pack1Credits: number
  pack2Price: number
  pack2Credits: number
  pack3Price: number
  pack3Credits: number
  promoEnabled: boolean
  promoLabel: string | null
  promoPlan: string | null
  promoDiscountedPrice: number | null
  promoCode: string | null
  promoEndDate: string | null
}

// The plain-number fields ConfigRow/updateConfigField work with — narrower than keyof
// PricingConfig now that the interface also has boolean/nullable-string promo fields, which
// would otherwise widen config[field] to a union including those types.
type NumericPricingField =
  | 'freeCredits' | 'essentialPrice' | 'essentialCredits' | 'proPrice' | 'proCredits'
  | 'businessPrice' | 'businessCredits' | 'essentialYearlyPrice' | 'proYearlyPrice' | 'businessYearlyPrice'
  | 'miniCredits' | 'miniYearlyPrice' | 'pack1Price' | 'pack1Credits'
  | 'pack2Price' | 'pack2Credits' | 'pack3Price' | 'pack3Credits'

interface AiFeature {
  key: string
  label: string
  creditCost: number
  enabled: boolean
}

type LoadState = 'loading' | 'forbidden' | 'ready' | 'error'

export default function AdminPricingPage() {
  const [state, setState] = useState<LoadState>('loading')
  const [config, setConfig] = useState<PricingConfig | null>(null)
  const [features, setFeatures] = useState<AiFeature[]>([])
  const [savingConfig, setSavingConfig] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [newFeature, setNewFeature] = useState({ key: '', label: '', creditCost: 1 })
  const [addingFeature, setAddingFeature] = useState(false)

  const load = useCallback(() => {
    fetch('/api/admin/pricing')
      .then(async r => {
        if (r.status === 403) { setState('forbidden'); return }
        if (!r.ok) { setState('error'); return }
        const d = await r.json()
        setConfig(d.config)
        setFeatures(d.features)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  useEffect(() => { load() }, [load])

  const updateConfigField = (field: NumericPricingField, value: number) => {
    setConfig(c => c ? { ...c, [field]: value } : c)
  }

  const updatePromoField = <K extends keyof PricingConfig>(field: K, value: PricingConfig[K]) => {
    setConfig(c => c ? { ...c, [field]: value } : c)
  }

  const saveConfig = async () => {
    if (!config) return
    setSavingConfig(true)
    try {
      const res = await fetch('/api/admin/pricing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      })
      if (!res.ok) throw new Error()
      setSavedAt(Date.now())
    } catch {
      // no-op — button re-enables, user can retry
    } finally {
      setSavingConfig(false)
    }
  }

  const updateFeature = async (key: string, patch: Partial<AiFeature>) => {
    setFeatures(fs => fs.map(f => f.key === key ? { ...f, ...patch } : f))
    await fetch(`/api/admin/pricing/features/${encodeURIComponent(key)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {})
  }

  const addFeature = async () => {
    if (!newFeature.key.trim() || !newFeature.label.trim()) return
    setAddingFeature(true)
    try {
      const res = await fetch('/api/admin/pricing/features', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newFeature),
      })
      if (!res.ok) throw new Error()
      const { feature } = await res.json()
      setFeatures(fs => [...fs, feature])
      setNewFeature({ key: '', label: '', creditCost: 1 })
    } catch {
      // no-op
    } finally {
      setAddingFeature(false)
    }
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

  if (state === 'error' || !config) {
    return <div className="p-10 text-center text-sm text-rose-500">Impossible de charger la configuration tarifaire.</div>
  }

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="px-6 lg:px-10 py-8 lg:py-10 max-w-[1200px]">
          <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-as-amber mb-2">
            Administration
          </div>
          <h1 className="font-display font-bold tracking-tight text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">
            Configuration tarifaire
          </h1>
          <p className="text-as-muted mt-2 text-[15px]">
            Ces valeurs pilotent l&apos;ensemble de l&apos;application — plans, packs de crédits et coûts par action IA.
          </p>
        </div>
      </section>

      <section className="px-6 lg:px-10 py-8 max-w-[1200px] space-y-10">

        {/* Plans */}
        <div>
          <h2 className="font-display font-bold text-lg text-as-ink mb-3">Plans d&apos;abonnement</h2>
          <div className="rounded-2xl border border-as-line bg-white shadow-sm overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-as-line text-left text-xs uppercase tracking-wide text-as-muted">
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Prix (€/mois)</th>
                  <th className="px-4 py-3 font-semibold">Crédits / mois</th>
                </tr>
              </thead>
              <tbody>
                <ConfigRow label="Découverte (gratuit, une seule fois à l’inscription)" priceField={null} creditsField="freeCredits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Essentiel" priceField="essentialPrice" creditsField="essentialCredits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Pro" priceField="proPrice" creditsField="proCredits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Business" priceField="businessPrice" creditsField="businessCredits" config={config} onChange={updateConfigField} />
              </tbody>
            </table>
          </div>
        </div>

        {/* Yearly subscriptions: the amount must match the yearly Stripe Price, which is what the
            customer is charged. */}
        <div>
          <h2 className="font-display font-bold text-lg text-charcoal mb-3">Abonnements annuels</h2>
          <p className="text-sm text-charcoal/45 mb-3">
            Prix de l&apos;année entière. Les crédits des douze mois sont donnés d&apos;un coup. Chaque prix doit être le même que celui du tarif annuel créé dans Stripe. Mini n&apos;existe qu&apos;à l&apos;année.
          </p>
          <div className="rounded-2xl border border-accent-100 bg-white shadow-sm overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-accent-100 text-left text-xs uppercase tracking-wide text-charcoal/40">
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Prix (€/an)</th>
                  <th className="px-4 py-3 font-semibold">Crédits / mois</th>
                </tr>
              </thead>
              <tbody>
                <ConfigRow label="Mini" priceField="miniYearlyPrice" creditsField="miniCredits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Essentiel" priceField="essentialYearlyPrice" creditsField="essentialCredits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Pro" priceField="proYearlyPrice" creditsField="proCredits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Business" priceField="businessYearlyPrice" creditsField="businessCredits" config={config} onChange={updateConfigField} />
              </tbody>
            </table>
          </div>
        </div>

        {/* Promotion — a single active promo at a time, read by the public /api/pricing
            endpoint (activePromo() in src/lib/pricing.ts), which is what the sitewide banner
            and every pricing display actually check. Toggling this off or letting the end
            date pass turns it off everywhere at once, no redeploy needed. */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-lg text-as-ink">Promotion</h2>
            <button
              onClick={() => updatePromoField('promoEnabled', !config.promoEnabled)}
              className={cn(
                'px-3 py-1 rounded-full text-xs font-semibold transition-colors',
                config.promoEnabled ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' : 'bg-rose-50 border border-rose-200 text-rose-600',
              )}
            >
              {config.promoEnabled ? 'Active' : 'Désactivée'}
            </button>
          </div>
          <p className="text-sm text-as-muted mb-3">
            Affiche un prix barré partout (accueil, /pricing, facturation) et un bandeau sur tout le site tant qu&apos;elle est active et que la date de fin n&apos;est pas dépassée. Le code doit correspondre exactement au Code promotionnel créé dans Stripe (Produits → Coupons).
          </p>
          <div className="rounded-2xl border border-as-line bg-white shadow-sm p-4 grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Libellé</label>
              <input
                value={config.promoLabel ?? ''}
                onChange={e => updatePromoField('promoLabel', e.target.value)}
                placeholder="Offre de lancement, la première année"
                aria-describedby="promo-label-hint"
                className="w-full rounded-lg border border-as-line px-3 py-2 text-sm focus:outline-none focus:border-accent-400"
              />
              {/* The site shows the discounted price "par mois" and knows nothing of the Stripe
                  coupon's duration: the label is the only place that can say it. */}
              <p id="promo-label-hint" className="mt-1 text-xs text-as-muted">
                Affiché à côté du prix remisé. Si le coupon Stripe ne dure qu&apos;un temps, écrivez-le ici (« les 3 premiers mois », « la première année ») : le site ne le sait pas.
              </p>
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Plan concerné</label>
              <select
                value={config.promoPlan ?? ''}
                onChange={e => updatePromoField('promoPlan', e.target.value || null)}
                className="w-full rounded-lg border border-as-line px-3 py-2 text-sm bg-white focus:outline-none focus:border-accent-400"
              >
                <option value="">— Aucun —</option>
                <option value="ESSENTIAL">Essentiel</option>
                <option value="PRO">Pro</option>
                <option value="BUSINESS">Business</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Prix promo (€/mois)</label>
              <input
                type="number"
                min={0}
                value={config.promoDiscountedPrice ?? ''}
                onChange={e => updatePromoField('promoDiscountedPrice', e.target.value === '' ? null : Number(e.target.value))}
                placeholder="19"
                className="w-full rounded-lg border border-as-line px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-accent-400"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Code promotionnel Stripe</label>
              <input
                value={config.promoCode ?? ''}
                onChange={e => updatePromoField('promoCode', e.target.value.toUpperCase())}
                placeholder="ETE19"
                className="w-full rounded-lg border border-as-line px-3 py-2 text-sm font-mono focus:outline-none focus:border-accent-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Date de fin</label>
              <input
                type="date"
                value={config.promoEndDate ? config.promoEndDate.slice(0, 10) : ''}
                onChange={e => updatePromoField('promoEndDate', e.target.value ? new Date(e.target.value).toISOString() : null)}
                className="rounded-lg border border-as-line px-3 py-2 text-sm focus:outline-none focus:border-accent-400"
              />
            </div>
          </div>
        </div>

        {/* Credit packs */}
        <div>
          <h2 className="font-display font-bold text-lg text-as-ink mb-3">Packs de crédits (achat unique)</h2>
          <div className="rounded-2xl border border-as-line bg-white shadow-sm overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-as-line text-left text-xs uppercase tracking-wide text-as-muted">
                  <th className="px-4 py-3 font-semibold">Pack</th>
                  <th className="px-4 py-3 font-semibold">Prix (€)</th>
                  <th className="px-4 py-3 font-semibold">Crédits</th>
                </tr>
              </thead>
              <tbody>
                <ConfigRow label="Pack 1" priceField="pack1Price" creditsField="pack1Credits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Pack 2" priceField="pack2Price" creditsField="pack2Credits" config={config} onChange={updateConfigField} />
                <ConfigRow label="Pack 3" priceField="pack3Price" creditsField="pack3Credits" config={config} onChange={updateConfigField} />
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={saveConfig}
            disabled={savingConfig}
            className="rounded-xl bg-as-action hover:bg-as-action-hover disabled:opacity-50 text-as-ink px-5 py-2.5 font-semibold text-sm transition-colors flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {savingConfig ? 'Enregistrement…' : 'Enregistrer les tarifs'}
          </button>
          {savedAt && (
            <span className="text-sm text-emerald-600 flex items-center gap-1">
              <Check className="w-4 h-4" /> Enregistré
            </span>
          )}
        </div>

        {/* AI features */}
        <div>
          <h2 className="font-display font-bold text-lg text-as-ink mb-3">Coût des actions IA</h2>
          <p className="text-sm text-as-muted mb-3">
            Chaque action consomme des crédits déduits automatiquement. Désactiver une action la rend indisponible sans toucher au code.
          </p>
          <div className="rounded-2xl border border-as-line bg-white shadow-sm overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-as-line text-left text-xs uppercase tracking-wide text-as-muted">
                  <th className="px-4 py-3 font-semibold">Clé</th>
                  <th className="px-4 py-3 font-semibold">Libellé</th>
                  <th className="px-4 py-3 font-semibold">Coût (crédits)</th>
                  <th className="px-4 py-3 font-semibold">Activé</th>
                </tr>
              </thead>
              <tbody>
                {features.map(f => (
                  <tr key={f.key} className="border-b border-as-line last:border-0">
                    <td className="px-4 py-3 font-mono text-xs text-as-muted">{f.key}</td>
                    <td className="px-4 py-3">
                      <input
                        defaultValue={f.label}
                        onBlur={e => e.target.value !== f.label && updateFeature(f.key, { label: e.target.value })}
                        className="w-full bg-transparent border border-transparent hover:border-as-line focus:border-accent-400 rounded-lg px-2 py-1 text-sm focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min={0}
                        defaultValue={f.creditCost}
                        onBlur={e => {
                          const v = Number(e.target.value)
                          if (Number.isFinite(v) && v >= 0 && v !== f.creditCost) updateFeature(f.key, { creditCost: v })
                        }}
                        className="w-24 bg-transparent border border-as-line rounded-lg px-2 py-1 text-sm tabular-nums focus:outline-none focus:border-accent-400"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => updateFeature(f.key, { enabled: !f.enabled })}
                        className={cn(
                          'px-3 py-1 rounded-full text-xs font-semibold transition-colors',
                          f.enabled ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' : 'bg-rose-50 border border-rose-200 text-rose-600',
                        )}
                      >
                        {f.enabled ? 'Activé' : 'Désactivé'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add feature */}
        <div>
          <h2 className="font-display font-bold text-lg text-as-ink mb-3">Ajouter une nouvelle action IA</h2>
          <p className="text-sm text-as-muted mb-3">
            Ex : remplacement de ciel, panorama 360°, rendu de nuit, upscale vidéo, suppression d&apos;objet — définissez une clé stable, un libellé et un coût, sans toucher au backend.
          </p>
          <div className="rounded-2xl border border-as-line bg-white shadow-sm p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Clé (unique)</label>
              <input
                value={newFeature.key}
                onChange={e => setNewFeature(f => ({ ...f, key: e.target.value }))}
                placeholder="skyReplacement"
                className="rounded-lg border border-as-line px-3 py-2 text-sm focus:outline-none focus:border-accent-400"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Libellé</label>
              <input
                value={newFeature.label}
                onChange={e => setNewFeature(f => ({ ...f, label: e.target.value }))}
                placeholder="Remplacement de ciel"
                className="rounded-lg border border-as-line px-3 py-2 text-sm focus:outline-none focus:border-accent-400"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-widest text-as-muted block mb-1">Coût (crédits)</label>
              <input
                type="number"
                min={0}
                value={newFeature.creditCost}
                onChange={e => setNewFeature(f => ({ ...f, creditCost: Number(e.target.value) }))}
                className="w-24 rounded-lg border border-as-line px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-accent-400"
              />
            </div>
            <button
              onClick={addFeature}
              disabled={addingFeature || !newFeature.key.trim() || !newFeature.label.trim()}
              className="rounded-lg bg-as-action hover:bg-as-action-hover disabled:opacity-50 text-as-ink px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Ajouter
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

function ConfigRow({
  label, priceField, creditsField, config, onChange,
}: {
  label: string
  priceField: NumericPricingField | null
  creditsField: NumericPricingField
  config: PricingConfig
  onChange: (field: NumericPricingField, value: number) => void
}) {
  return (
    <tr className="border-b border-as-line last:border-0">
      <td className="px-4 py-3 text-as-muted font-medium">{label}</td>
      <td className="px-4 py-3">
        {priceField ? (
          <input
            type="number"
            min={0}
            value={config[priceField]}
            onChange={e => onChange(priceField, Number(e.target.value))}
            className="w-24 bg-transparent border border-as-line rounded-lg px-2 py-1 text-sm tabular-nums focus:outline-none focus:border-accent-400"
          />
        ) : (
          <span className="text-as-muted">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <input
          type="number"
          min={0}
          value={config[creditsField]}
          onChange={e => onChange(creditsField, Number(e.target.value))}
          className="w-24 bg-transparent border border-as-line rounded-lg px-2 py-1 text-sm tabular-nums focus:outline-none focus:border-accent-400"
        />
      </td>
    </tr>
  )
}
