import { NextResponse, type NextRequest } from 'next/server'
import { auth, SESSION_COOKIE } from '@/auth'

// Where a page sends a session refused since a password reset (src/auth.ts): its cookie is cleared,
// then the visitor signs in again. auth() does the clearing, so that a session still good, sent here
// by a link from elsewhere, is not signed out.
export async function GET(req: NextRequest) {
  const session = await auth()
  const res = NextResponse.redirect(new URL(session?.user ? '/app' : '/signin', req.url))
  if (!session?.user) {
    for (const { name } of req.cookies.getAll()) {
      if (SESSION_COOKIE.test(name)) res.cookies.set({ name, value: '', path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax', secure: name.startsWith('__Secure-') })
    }
  }
  return res
}
