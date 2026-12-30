import { SiteHeader } from '@/components/site/SiteHeader'
import { SkipLink } from '@/components/site/SkipLink'
import { SiteFooter } from '@/components/site/SiteFooter'
import { setRequestLocale } from 'next-intl/server'
import { note } from '@/lib/fonts'

// The notes' italic is declared here, so only the public pages preload it.
// The year of the footer, on the pages that nothing else refreshes.
export const revalidate = 86400

// Next draws the layouts and the page of an address at the same time: each one names the language for
// itself (setRequestLocale), or the first to ask for it reads the request's headers and the page is no
// longer prerendered.
export default async function MarketingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale)
  return (
    <div className={note.variable}>
      <SkipLink />
      <SiteHeader />
      <main id="contenu">{children}</main>
      <SiteFooter />
    </div>
  )
}
