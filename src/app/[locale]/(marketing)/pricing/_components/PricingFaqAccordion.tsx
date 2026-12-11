'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  imageGenerationCost: number
  imageRetouchCost: number
  marketingVideoCost: number
  freeCredits: number
  /** Whether yearly plans are on sale. */
  yearly: boolean
}

// Costs come in as props from the server-rendered parent (pricing/page.tsx, which already
// reads them via listAiFeatures()) rather than being fetched or hardcoded here — same
// "single source of truth" rule as everywhere else pricing numbers show up, so this text
// can never drift from what an admin actually configured.
export function PricingFaqAccordion({ imageGenerationCost, imageRetouchCost, marketingVideoCost, freeCredits, yearly }: Props) {
  const [openFaq, setOpenFaq] = useState<number | null>(null)

  const PRICING_FAQS = [
    { q: 'Qu\'est-ce qu\'un crédit ?', a: `Un crédit est consommé à chaque action IA : une génération d'image coûte ${imageGenerationCost} crédit${imageGenerationCost === 1 ? '' : 's'}, une retouche ${imageRetouchCost} crédit${imageRetouchCost === 1 ? '' : 's'}, une vidéo du kit marketing ${marketingVideoCost} crédit${marketingVideoCost === 1 ? '' : 's'} par format.` },
    { q: 'Combien coûte une vidéo avant/après ?', a: `Chaque format vidéo du kit marketing (Reel, Story, paysage ou carré) coûte ${marketingVideoCost} crédit${marketingVideoCost === 1 ? '' : 's'} et se génère à partir d'un rendu déjà créé : vous ne payez que les formats que vous choisissez.` },
    { q: 'Les crédits mensuels non utilisés sont-ils reportés ?', a: 'Non. Les crédits inclus dans un abonnement mensuel sont remis à neuf chaque mois et ne se cumulent pas. Les crédits achetés en pack, eux, n\'expirent jamais.' },
    { q: 'Que contient l\'offre Découverte ?', a: `${freeCredits} crédit${freeCredits === 1 ? '' : 's'} gratuit${freeCredits === 1 ? '' : 's'} chaque mois, sans carte bancaire, avec accès à tous les décors.` },
    { q: 'Puis-je changer de forfait à tout moment ?', a: 'Oui. Le changement est immédiat : la nouvelle formule remplace l\'ancienne, et les jours non utilisés d\'une formule mensuelle sont déduits. Aucun frais de résiliation.' },
    ...(yearly ? [{ q: 'Comment fonctionne l\'abonnement annuel ?', a: 'Vous payez l\'année en une fois, à prix réduit, et recevez tout de suite les crédits des douze mois, à utiliser quand vous voulez jusqu\'au renouvellement.' }] : []),
    { q: 'Puis-je acheter des crédits supplémentaires ?', a: 'Oui — des packs de crédits ponctuels sont disponibles depuis votre compte, en plus de votre abonnement. Ils n\'expirent jamais.' },
    { q: 'Proposez-vous des tarifs pour les grandes équipes ?', a: 'Oui — contactez notre équipe pour un tarif sur mesure au-delà du forfait Business ou pour des groupes multi-sites.' },
  ]

  return (
    <div className="flex flex-col divide-y divide-charcoal/[0.07]">
      {PRICING_FAQS.map((faq, i) => (
        <div key={i} className="py-2">
          <button
            onClick={() => setOpenFaq(openFaq === i ? null : i)}
            aria-expanded={openFaq === i}
            aria-controls={`pricing-faq-panel-${i}`}
            className="w-full flex items-start justify-between gap-4 py-3 text-left"
          >
            <span className={cn('font-medium text-sm transition-colors', openFaq === i ? 'text-accent-600' : 'text-charcoal/75')}>
              {faq.q}
            </span>
            {openFaq === i ? <ChevronUp className="w-4 h-4 text-accent-500 mt-0.5 shrink-0" /> : <ChevronDown className="w-4 h-4 text-charcoal/30 mt-0.5 shrink-0" />}
          </button>
          {openFaq === i && (
            <p id={`pricing-faq-panel-${i}`} className="pb-3 text-sm text-charcoal/50 leading-relaxed">
              {faq.a}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
