'use client'

import { SessionProvider } from 'next-auth/react'
import { Suspense, type ReactNode } from 'react'
import { PostHogPageview } from '@/components/analytics/PostHogPageview'
import { ConsentProvider } from '@/components/consent/ConsentProvider'
import { CookieBanner } from '@/components/consent/CookieBanner'
import { MetaPixel } from '@/components/consent/MetaPixel'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ConsentProvider>
      <SessionProvider>
        <Suspense fallback={null}>
          <PostHogPageview />
        </Suspense>
        <Suspense fallback={null}>
          <MetaPixel />
        </Suspense>
        {/* First in the page's order, so a keyboard reaches the question before the menu; fixed at the
            foot of the screen all the same. */}
        <CookieBanner />
        {children}
      </SessionProvider>
    </ConsentProvider>
  )
}
