import type { Metadata } from 'next'
import { Suspense } from 'react'
import { UnsubscribeClient } from './UnsubscribeClient'
import { CONTACT_EMAIL } from '@/lib/site-config'
import { editionTr, type EditionParams } from '@/lib/edition-page.server'

// In French, and in German for the German edition (GERMAN_PATHS).
export async function generateMetadata({ params }: { params: EditionParams }): Promise<Metadata> {
  const tr = await editionTr(params)
  return { title: tr('Désinscription'), robots: { index: false, follow: false } }
}

export default function UnsubscribePage() {
  return (
    <section className="min-h-[60vh] flex items-center justify-center px-4 sm:px-6 py-24">
      <Suspense fallback={null}>
        <UnsubscribeClient contactEmail={CONTACT_EMAIL} />
      </Suspense>
    </section>
  )
}
