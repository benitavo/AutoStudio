import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import bcrypt from 'bcryptjs'
import { SESSION_COOKIE } from '@/auth'
import { db } from '@/lib/db'

export async function POST(req: NextRequest) {
  const { token, email, password } = await req.json().catch(() => ({}))

  if (![token, email, password].every(v => typeof v === 'string' && v)) {
    return NextResponse.json({ error: 'Paramètres manquants.' }, { status: 400 })
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' }, { status: 400 })
  }

  const record = await db.verificationToken.findUnique({
    where: { identifier_token: { identifier: `reset:${email}`, token } },
  })

  if (!record || record.expires < new Date()) {
    return NextResponse.json({ error: 'Lien invalide ou expiré.' }, { status: 400 })
  }

  const user = await db.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, emailVerified: true } })
  if (!user) return NextResponse.json({ error: 'Compte introuvable.' }, { status: 404 })

  const hash = await bcrypt.hash(password, 12)
  // The link was received at that address: it proves as much as the confirmation email does.
  // Whoever was signed in with the old password is signed out, on every device (auth.ts).
  const now = new Date()
  await db.user.update({ where: { id: user.id }, data: { password: hash, emailVerified: user.emailVerified ?? now, sessionsValidFrom: now } })
  await db.verificationToken.delete({ where: { identifier_token: { identifier: `reset:${email}`, token } } })

  // This browser's too: the sign-in page would otherwise send it straight back to the app.
  const jar = await cookies()
  jar.getAll().filter(c => SESSION_COOKIE.test(c.name)).forEach(c => jar.delete({ name: c.name, path: '/', secure: c.name.startsWith('__Secure-') }))
  return NextResponse.json({ ok: true })
}
