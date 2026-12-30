import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { provisionWorkspace } from '@/lib/workspace'
import { checkRateLimit, clientIp, tooManyRequests, HOUR } from '@/lib/rate-limit'
import { trackServerEvent } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { sendVerificationEmail } from '@/lib/email'
import crypto from 'crypto'
import { SITE_URL } from '@/lib/site-config'
import { normalizePhone } from '@/lib/phone'
import { getTr } from '@/i18n/tr.server'

/**
 * POST /api/auth/register
 *
 * Creates a new account with a hashed password and provisions a workspace.
 * Returns 200 on success; the client then calls signIn() to issue a JWT.
 *
 * Validation rules:
 *   - email: required, must be a valid format
 *   - password: required, minimum 8 characters
 *   - name: optional; defaults to the email local-part
 *   - phone: required (src/lib/phone.ts)
 *   - companyName: optional; used as the workspace name if provided, falling back to `name`
 *
 * Special handling:
 *   - If an account exists *without* a password (legacy email-only user) and
 *     the same email is used to register, we SET the password on the existing
 *     account rather than creating a duplicate. This is the only safe "upgrade"
 *     path from legacy → password accounts.
 *   - If an account already has a password, we reject with 409.
 */
export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string; name?: string; companyName?: string; phone?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const email       = body.email?.trim().toLowerCase()
  const password    = body.password ?? ''
  const name        = body.name?.trim() || undefined
  const companyName = body.companyName?.trim() || undefined
  const phone       = normalizePhone(body.phone)

  // ── Validation ─────────────────────────────────────────────────────────
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Veuillez saisir une adresse e-mail valide.' }, { status: 400 })
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' }, { status: 400 })
  }
  if (password.length > 200) {
    return NextResponse.json({ error: 'Le mot de passe est trop long.' }, { status: 400 })
  }
  if (!phone) {
    return NextResponse.json({ error: 'Numéro de téléphone invalide.' }, { status: 400 })
  }

  // Every new account gets a free render and sends a verification email, so sign-ups from one
  // address are capped to keep both from being farmed.
  // Inside the try: a database failure must answer JSON, the form cannot read anything else.
  try {
    if (!(await checkRateLimit(`register:${clientIp(req)}`, 5, HOUR))) {
      return tooManyRequests('Trop de comptes créés depuis cette connexion. Réessayez dans une heure.')
    }

    const existing = await db.user.findUnique({
      where:  { email },
      select: { id: true },
    })

    if (existing) {
      return NextResponse.json(
        { error: 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous plutôt.' },
        { status: 409 },
      )
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const { locale } = await getTr()

    // ── Fresh account → create user + workspace + membership ─────────────
    // One transaction: a user row without its workspace would be an account that can sign in
    // but has nowhere to put credits or photos.
    const { user, workspaceId, freeCredits } = await db.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          email,
          name:     name ?? email.split('@')[0],
          password: passwordHash,
          phone,
          locale,
          // emailVerified reste null jusqu'à confirmation par email
        },
      })
      // The company name is what the Marketing Kit end card falls back to when no BrandKit
      // exists (see src/lib/brand-kit.ts) — prefer it over the person's own name.
      const provisioned = await provisionWorkspace(user.id, companyName ?? name ?? 'My Workspace', tx)
      return { user, ...provisioned }
    })

    trackServerEvent(ANALYTICS_EVENTS.ACCOUNT_CREATED, {
      userId: user.id,
      email: user.email,
      plan: 'FREE',
      remainingCredits: freeCredits,
      workspaceId,
      method: 'credentials',
    })

    // Email de vérification
    const verifToken   = crypto.randomBytes(32).toString('hex')
    const verifExpires = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24h
    await db.verificationToken.create({
      data: { identifier: `verify:${email}`, token: verifToken, expires: verifExpires },
    })
    const verifyLink = `${SITE_URL}/api/auth/verify-email?token=${verifToken}&email=${encodeURIComponent(email)}`
    // Awaited: on serverless, work still pending once the response is sent can be cut off,
    // and this email is the only way the new account can verify its address.
    await sendVerificationEmail(email, verifyLink)

    console.log(`[auth/register] created account for ${email}`)
    return NextResponse.json({ ok: true })

  } catch (err) {
    console.error('[auth/register] error:', err)
    return NextResponse.json(
      { error: 'La création du compte a échoué. Veuillez réessayer.' },
      { status: 500 },
    )
  }
}
