'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Upload, Check, Loader2 } from 'lucide-react'
import { useTr } from '@/i18n/tr'

export default function BrandKitPage() {
  const tr = useTr()
  const fileRef = useRef<HTMLInputElement>(null)
  const [businessName, setBusinessName] = useState('')
  const [logoUrl, setLogoUrl]           = useState<string | null>(null)
  const [logoFile, setLogoFile]         = useState<File | null>(null)
  const [logoPreview, setLogoPreview]   = useState<string | null>(null)
  const [primaryColor, setPrimaryColor] = useState('#1B1E22')
  const [loading, setLoading]           = useState(true)
  const [saving, setSaving]             = useState(false)
  const [saved, setSaved]               = useState(false)
  const [error, setError]               = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/brand-kit/default')
      .then(r => r.json())
      .then(d => {
        setBusinessName(d.businessName ?? '')
        setLogoUrl(d.logoUrl ?? null)
        setPrimaryColor(d.primaryColor ?? '#1B1E22')
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  function handleFile(file: File) {
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('businessName', businessName)
      formData.append('primaryColor', primaryColor)
      if (logoFile) formData.append('logo', logoFile)

      const res = await fetch('/api/brand-kit', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) throw new Error(tr(data.error ?? 'Erreur inconnue'))

      setLogoUrl(data.logoUrl ?? null)
      setLogoFile(null)
      setLogoPreview(null)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Erreur inconnue'))
    } finally {
      setSaving(false)
    }
  }

  const displayedLogo = logoPreview ?? logoUrl

  if (loading) {
    return (
      <div className="pb-24 lg:pb-12 flex items-center justify-center py-24">
        <Loader2 className="w-5 h-5 text-as-amber animate-spin" />
      </div>
    )
  }

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="mx-auto px-6 lg:px-10 py-8 max-w-[900px]">
          <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-as-amber mb-2">{tr('Kit de marque')}</div>
          <h1 className="font-display font-bold text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">{tr('Votre marque.')}</h1>
          <p className="text-as-muted mt-2 text-[15px]">
            {tr('Votre nom et votre logo apparaissent automatiquement sur l\'écran de fin de vos vidéos marketing.')}
          </p>
        </div>
      </section>

      <div className="mx-auto px-6 lg:px-10 py-8 max-w-[900px] space-y-6">
        {/* Business name */}
        <div className="rounded-2xl border border-as-line bg-white shadow-sm p-6">
          <h2 id="brand-name-title" className="font-display font-semibold text-base text-as-ink mb-4">{tr('Nom de l\'entreprise')}</h2>
          <input
            type="text"
            aria-labelledby="brand-name-title"
            autoComplete="organization"
            value={businessName}
            onChange={e => setBusinessName(e.target.value)}
            placeholder={tr('Concession Dupont')}
            className="w-full max-w-sm bg-as-cream border border-as-line rounded-xl px-4 py-2.5 text-sm text-as-ink placeholder:text-as-muted focus:outline-none focus:border-accent-400 focus:bg-white transition-colors"
          />
        </div>

        {/* Logo */}
        <div className="rounded-2xl border border-as-line bg-white shadow-sm p-6">
          <h2 className="font-display font-semibold text-base text-as-ink mb-4">{tr('Logo')}</h2>
          <div className="flex items-center gap-5">
            <button
              onClick={() => fileRef.current?.click()}
              aria-label={displayedLogo ? 'Changer le logo' : 'Importer un logo'}
              className="w-24 h-24 rounded-xl border-2 border-dashed border-as-line hover:border-accent-400 flex items-center justify-center bg-as-cream hover:bg-as-cream transition-all shrink-0 overflow-hidden"
            >
              {displayedLogo
                ? <Image src={displayedLogo} alt="" width={80} height={80} className="max-w-[80px] max-h-[80px] object-contain" unoptimized />
                : <Upload className="w-6 h-6 text-as-muted" strokeWidth={1.5} />
              }
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
            />
            <div>
              <button onClick={() => fileRef.current?.click()} className="hit-area relative text-sm font-medium text-as-amber hover:text-as-ink">
                {displayedLogo ? tr('Changer le logo') : tr('Importer un logo')}
              </button>
              <p className="text-xs text-as-muted mt-1">{tr('PNG avec fond transparent recommandé · 5 Mo max')}</p>
            </div>
          </div>
        </div>

        {/* Color */}
        <div className="rounded-2xl border border-as-line bg-white shadow-sm p-6">
          <h2 className="font-display font-semibold text-base text-as-ink mb-4">{tr('Couleur de marque')}</h2>
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label="Couleur de marque"
              value={primaryColor}
              onChange={e => setPrimaryColor(e.target.value)}
              className="w-12 h-12 shrink-0 rounded-xl cursor-pointer bg-transparent border-0 p-0"
            />
            <input
              type="text"
              aria-label="Code hexadécimal de la couleur"
              value={primaryColor}
              onChange={e => setPrimaryColor(e.target.value)}
              className="w-32 bg-as-cream border border-as-line rounded-lg px-3 py-2 text-sm font-mono uppercase text-as-ink focus:outline-none focus:border-accent-400"
            />
            <span className="text-sm text-as-muted">{tr('Couleur d\'accent par défaut du Kit marketing')}</span>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-3">{error}</p>
        )}

        <button
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-as-action hover:bg-as-action-hover disabled:opacity-60 text-as-ink font-semibold text-sm shadow-accent-sm transition-all"
        >
          {saving
            ? <><Loader2 className="w-4 h-4 animate-spin" />{' '}{tr('Enregistrement…')}</>
            : saved
              ? <><Check className="w-4 h-4" strokeWidth={2.5} />{' '}{tr('Enregistré !')}</>
              : tr('Enregistrer')
          }
        </button>
      </div>
    </div>
  )
}
