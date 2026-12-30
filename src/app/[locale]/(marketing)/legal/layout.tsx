import type { Metadata } from 'next'
import { asLocale } from '@/lib/content-seo'
import { socialMeta } from '@/lib/seo'
import { getTr } from '@/i18n/tr.server'

// The picture of a shared legal page; its title and description come from the page (legalMetadata).
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return socialMeta(await getTr(asLocale((await params).locale)), {})
}

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return children
}
