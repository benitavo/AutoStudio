'use client'

import { useEffect, useState } from 'react'
import { BadgeCheck, ImagePlus, Images, Mic, Wand2 } from 'lucide-react'
import { useTr } from '@/i18n/tr'

// What AutoStudio can do, shown in turn while a render is being made, as on Florelis: the wait is
// the moment people read. Each tip names something the dealer can find in the editor.
const EVERY_MS = 7000

export function WaitingTips() {
  const tr = useTr()
  const tips = [
    { icon: Wand2, text: tr('Un détail à changer ? Écrivez-le en une phrase sous le rendu : pas besoin de tout refaire.') },
    { icon: ImagePlus, text: tr('Importez la photo de votre showroom : elle devient le décor de toutes vos voitures.') },
    { icon: BadgeCheck, text: tr('Votre logo peut se poser tout seul sur chaque rendu.') },
    { icon: Images, text: tr('Vous pouvez traiter jusqu’à 20 photos en une seule fois : toute l’annonce d’un véhicule.') },
    { icon: Mic, text: tr('Les mains prises ? Dictez votre demande avec le micro.') },
  ]
  // A different first tip from one wait to the next.
  const [index, setIndex] = useState(() => Math.floor(Math.random() * tips.length))
  useEffect(() => {
    const timer = window.setInterval(() => setIndex(i => i + 1), EVERY_MS)
    return () => window.clearInterval(timer)
  }, [])
  const { icon: Icon, text } = tips[index % tips.length]
  return (
    // Not announced: a tip read aloud every 7 seconds would drown the status.
    <div aria-live="off" data-waiting-tips className="mt-5 pt-5 border-t border-charcoal/[0.08] flex items-start gap-3 text-left min-h-[96px]">
      <span className="grid place-items-center w-9 h-9 shrink-0 rounded-lg bg-accent-50 text-accent-600" aria-hidden><Icon className="w-[18px] h-[18px]" strokeWidth={1.75} /></span>
      <p className="text-sm leading-relaxed text-charcoal/70">{text}</p>
    </div>
  )
}
