import { getTr } from '@/i18n/tr.server'
import { H2, SOFT } from '@/components/croquis/styles'
import { cn } from '@/lib/utils'

// What a buyer sees when the address of a car is wrong, or its page was taken down (a printed QR
// code outlives the sale). Nothing to sell here: this visitor is the dealer's customer, not ours.
export default async function CarNotFound() {
  const tr = await getTr()
  return (
    <main className="page-container flex min-h-screen flex-col justify-center py-16">
      <h1 className={cn(H2, 'text-as-ink')}>{tr('Cette annonce n\'est pas disponible.')}</h1>
      <p className={cn('mt-4 text-lg', SOFT)}>{tr('La voiture a peut-être été vendue. Contactez directement le garage.')}</p>
    </main>
  )
}
