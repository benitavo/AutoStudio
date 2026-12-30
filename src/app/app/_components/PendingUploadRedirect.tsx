'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { hasPendingUpload } from '@/lib/pending-upload'

// A photo dropped on the home page, still waiting in this browser (pending-upload.ts): the visitor
// came to render it. Every way into an account that ends on the dashboard (signing in instead of
// signing up, the verification link, Google's return) goes on to the editor, which opens it.
// Renders nothing.
export function PendingUploadRedirect() {
  const router = useRouter()
  useEffect(() => {
    let live = true
    void hasPendingUpload().then(pending => { if (pending && live) router.replace('/app/create') })
    return () => { live = false }
  }, [router])
  return null
}
