import { notFound } from 'next/navigation'

// Any address the public site does not have: its own 404 page (../not-found.tsx), in the language of
// the address, instead of Next's bare English one.
export const dynamic = 'force-static'

export default function UnknownPage() {
  notFound()
}
