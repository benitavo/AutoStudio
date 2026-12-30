import { RootDocument, rootMetadata } from '@/components/RootDocument'
import { getTr } from '@/i18n/tr.server'

export const metadata = { ...rootMetadata, robots: { index: false, follow: false } }

export default async function CarPageLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getTr()
  return <RootDocument locale={locale} publicTexts>{children}</RootDocument>
}
