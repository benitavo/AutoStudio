import Image from 'next/image'
import { CAR_STYLES } from '@/lib/carStyles'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'

const AUDIENCE: Record<string, string> = {
  'showroom-lumiere': trKey('Tout le stock : lumineux, rassurant, l’image d’une vraie concession'),
  'studio-noir':      trKey('Sportives, premium et réseaux sociaux : la carrosserie dessinée par la lumière'),
  'studio-blanc':     trKey('Annonces façon catalogue : fond neutre, le véhicule au centre'),
  'showroom-nuit':    trKey('Haut de gamme et véhicules coup de cœur : ambiance chaleureuse et soignée'),
}

export async function StyleCardsGrid() {
  const tr = await getTr()
  return (
    <div className="not-prose my-6 grid gap-3 sm:grid-cols-2">
      {CAR_STYLES.map((style) => (
        <div key={style.slug} className="flex gap-3 rounded-card border border-as-line p-4">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-img">
            <Image src={style.image} alt={tr(style.name)} fill className="object-cover" sizes="64px" />
          </div>
          <div className="min-w-0">
            <h3 className="mb-1 text-[15px] font-bold text-ink">{tr(style.name)}</h3>
            <p className="mb-2 text-sm leading-relaxed text-as-muted">{tr(style.desc)}</p>
            <p className="text-[13px] font-medium text-as-amber">{tr(AUDIENCE[style.slug])}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
