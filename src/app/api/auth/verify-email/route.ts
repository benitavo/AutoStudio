import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/auth'

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')
  const email = req.nextUrl.searchParams.get('email')

  const session = await auth()
  const go = (path: string) => NextResponse.redirect(new URL(path, req.url))
  // A link that no longer works. Mail scanners and double clicks open it twice: whoever is signed
  // in and already confirmed goes on to the app. /check-email needs a session, so a signed-out
  // visitor is told at sign-in, in words that don't reveal whether the account exists.
  const dead = async (error: 'invalid' | 'expired') => {
    if (!session?.user?.id) return go('/signin?notice=link')
    const account = await db.user.findUnique({ where: { id: session.user.id }, select: { emailVerified: true } })
    return go(account?.emailVerified ? '/app' : `/check-email?error=${error}`)
  }

  if (!token || !email) return dead('invalid')

  const record = await db.verificationToken.findUnique({
    where: { identifier_token: { identifier: `verify:${email}`, token } },
  }).catch(() => null)

  if (!record || record.expires < new Date()) {
    return dead('expired')
  }

  const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true } })
  if (!user) return dead('invalid')

  await db.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } })
  await db.verificationToken.delete({
    where: { identifier_token: { identifier: `verify:${email}`, token } },
  }).catch(() => {})

  // L'e-mail de bienvenue part maintenant sur le premier rendu réussi (voir
  // /api/background-swap), pas ici — beaucoup d'utilisateurs ont déjà généré un rendu
  // avant même de vérifier, grâce au rendu gratuit non vérifié.

  return go(session?.user ? '/app' : '/signin?notice=verified')
}
