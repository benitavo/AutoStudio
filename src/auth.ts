// First: drops a localhost NEXTAUTH_URL on a deployment before Auth.js reads it.
import '@/lib/auth-url-guard'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import NextAuth, { CredentialsSignin, type Session } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
import { PrismaAdapter } from '@auth/prisma-adapter'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { provisionWorkspace } from '@/lib/workspace'
import { GOOGLE_SIGN_IN_ENABLED } from '@/lib/site-config'
import { checkRateLimit, clientIp, HOUR, MINUTE } from '@/lib/rate-limit'
import { getTr } from '@/i18n/tr.server'
import { trackServerEvent } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'

/** Auth.js's session cookie, whole or in parts. */
export const SESSION_COOKIE = /^(?:__Secure-)?authjs\.session-token(?:\.\d+)?$/

/** Told apart from a wrong password by the sign-in form: signIn() answers `code: 'too_many_attempts'`. */
class TooManyAttempts extends CredentialsSignin {
  code = 'too_many_attempts'
}

// Guessing a password, on one account or from one connection. Every attempt counts, whether the
// address has an account or not: the answer must not tell.
async function mayAttempt(email: string, request: Request): Promise<boolean> {
  try {
    return await checkRateLimit(`signin:ip:${clientIp(request)}`, 50, HOUR)
      && await checkRateLimit(`signin:email:${email}`, 10, 15 * MINUTE)
  } catch (err) {
    console.error('[auth] rate limit unavailable:', err)
    return true
  }
}

// Full NextAuth instance (Node.js runtime — uses bcrypt + Prisma directly in authorize()).
// Lives outside app/api/auth/[...nextauth]/route.ts because Next's typed route handlers only
// allow a route module to export GET/POST/etc — anything else (auth, signIn, signOut) fails
// the build's route type-check. The route file just re-exports { GET, POST } from here.
const nextAuth = NextAuth({
  // Still JWT sessions (required — Credentials providers can't use database sessions). The
  // adapter below is only exercised by the Google provider: Auth.js's Credentials handling
  // never touches the adapter, authorize()'s return value goes straight into the JWT exactly
  // as before. This is what lets both providers coexist without changing the Credentials path.
  adapter: PrismaAdapter(db),
  session: { strategy: 'jwt' },

  providers: [
    // Registered only once the OAuth client is configured (see GOOGLE_SIGN_IN_ENABLED).
    ...(GOOGLE_SIGN_IN_ENABLED ? [GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // Google verifies the email before issuing it in the profile, so treating it as
      // pre-verified and auto-linking to an existing password account with the same email is
      // the standard, low-risk case for this flag — it would NOT be safe with an arbitrary or
      // unverified-email provider.
      allowDangerousEmailAccountLinking: true,
      // NOTE: this emailVerified is currently dead for brand-new sign-ups — Auth.js's own
      // core (handle-login.js, the no-existing-account OAuth branch) unconditionally does
      // `createUser({ ...profile, emailVerified: null })`, which overwrites whatever this
      // callback returns. Left in place in case that ever changes upstream; the real fix is
      // the explicit update in events.createUser below.
      profile(profile) {
        return {
          id: profile.sub,
          name: profile.name,
          email: profile.email,
          image: profile.picture,
          emailVerified: profile.email_verified ? new Date() : null,
        }
      },
    })] : []),
    CredentialsProvider({
      id:   'credentials',
      name: 'Email',
      credentials: {
        email:    { label: 'Email',    type: 'email'    },
        password: { label: 'Password', type: 'password' },
      },

      /**
       * Sign-in authorisation logic.
       *
       * Three paths, in order:
       *   1. New users → reject. Sign-up flows through /api/auth/register first.
       *   2. Users with a password set → bcrypt-validate against stored hash.
       *   3. Legacy users (no password set, created via the original email-only
       *      flow) → allow sign-in without a password to preserve backward
       *      compatibility with existing accounts. These users can set a
       *      password later via account settings.
       */
      async authorize(credentials, request) {
        const email    = (credentials?.email    as string | undefined)?.trim().toLowerCase()
        const password = (credentials?.password as string | undefined) ?? ''

        if (!email || !password) return null
        if (!(await mayAttempt(email, request))) throw new TooManyAttempts()

        try {
          const user = await db.user.findUnique({
            where:  { email },
            select: { id: true, email: true, name: true, password: true },
          })

          if (!user?.password) return null

          const ok = await bcrypt.compare(password, user.password)
          if (!ok) return null

          // The right password clears the account's count: a dealership signing in on several
          // devices must never be locked out.
          await db.rateLimitHit.deleteMany({ where: { key: `signin:email:${email}` } })
            .catch(() => { /* non-fatal */ })

          await db.user.update({
            where: { id: user.id },
            data:  { lastLoginAt: new Date() },
          }).catch(() => { /* non-fatal */ })

          return { id: user.id, email: user.email, name: user.name }

        } catch (err) {
          console.error('[auth] authorize error:', err)
          return null
        }
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      // Runs on sign-in (user defined) and every subsequent request (user undef).
      if (user?.id) {
        token.id = user.id
        // Not the token's own iat: Auth.js signs it anew at every visit, a stolen one included.
        token.signedInAt = Date.now()

        const member = await db.workspaceMember.findFirst({
          where:   { userId: user.id },
          orderBy: { joinedAt: 'asc' },
          select:  { workspaceId: true },
        })
        if (member) token.workspaceId = member.workspaceId
      }
      return token
    },

    async session({ session, token }) {
      if (token.id)          session.user.id          = token.id
      if (token.workspaceId) session.user.workspaceId = token.workspaceId
      return Object.assign(session, { signedInAt: typeof token.signedInAt === 'number' ? token.signedInAt : 0 })
    },
  },

  pages: {
    signIn: '/signin',
    error:  '/auth/error',
  },

  events: {
    // Fires once, right after the adapter inserts a brand-new User row — in this app that only
    // ever happens for the Google provider (Credentials' authorize() bypasses the adapter
    // entirely, exactly as before). Mirrors /api/auth/register's user+workspace+membership
    // bundle so a first-time Google sign-in ends up with somewhere to attach credits/photos to,
    // instead of a bare User row and a broken workspaceId lookup in the jwt() callback above.
    //
    // Also re-sets emailVerified here: Auth.js's core forces it to null on this exact code
    // path regardless of what the provider's profile() callback returns (verified by reading
    // node_modules/@auth/core/lib/actions/callback/handle-login.js directly — the no-existing-
    // account OAuth branch does `createUser({ ...profile, emailVerified: null })`, which wins
    // over our profile() mapping). Safe to always set here rather than re-check Google's claim,
    // since this handler only ever runs for Google sign-ups in this app.
    async createUser({ user }) {
      if (!user.id) return
      const locale = await getTr().then(tr => tr.locale).catch(() => 'fr')
      // A failure here doesn't block the sign-in: the dashboard provisions a missing workspace
      // on first visit (see provisionWorkspace).
      try {
        const [{ workspaceId, freeCredits }] = await Promise.all([
          provisionWorkspace(user.id, user.name ?? 'My Workspace'),
          db.user.update({ where: { id: user.id }, data: { emailVerified: new Date(), locale } }),
        ])

        trackServerEvent(ANALYTICS_EVENTS.ACCOUNT_CREATED, {
          userId: user.id,
          email: user.email ?? null,
          plan: 'FREE',
          remainingCredits: freeCredits,
          workspaceId,
          method: 'google',
        })
      } catch (err) {
        console.error('[auth] createUser workspace provisioning failed:', err)
      }
    },

    // Fires whenever a Google account is attached to a user, including the automatic link onto
    // an existing password account with the same email (allowDangerousEmailAccountLinking).
    // Sign-up doesn't verify the address, so an unverified password account may belong to
    // someone who registered this email before its real owner: Google has now proven
    // ownership, so the email is marked verified and that password is dropped (the owner keeps
    // Google sign-in and can set a new password via "mot de passe oublié").
    async linkAccount({ user }) {
      if (!user.id) return
      try {
        const existing = await db.user.findUnique({ where: { id: user.id }, select: { emailVerified: true } })
        if (!existing || existing.emailVerified) return
        // Whoever is signed in with that password goes with it; this Google sign-in gets its token after.
        const now = new Date()
        await db.user.update({ where: { id: user.id }, data: { emailVerified: now, password: null, sessionsValidFrom: now } })
      } catch (err) {
        console.error('[auth] linkAccount verification update failed:', err)
      }
    },

    async signIn({ user, account }) {
      if (!user?.id) return
      try {
        const member = await db.workspaceMember.findFirst({
          where:   { userId: user.id },
          orderBy: { joinedAt: 'asc' },
          include: { workspace: { select: { id: true, plan: true, monthlyCredits: true, bonusCredits: true } } },
        })
        trackServerEvent(ANALYTICS_EVENTS.LOGIN, {
          userId: user.id,
          email: user.email ?? null,
          plan: member?.workspace.plan ?? 'FREE',
          remainingCredits: member ? member.workspace.monthlyCredits + member.workspace.bonusCredits : 0,
          workspaceId: member?.workspace.id,
          method: account?.provider === 'google' ? 'google' : 'credentials',
        })
      } catch {
        // analytics must never break the login flow
      }
    },
  },
})

export const { handlers, signIn, signOut } = nextAuth

const sessionsValidFrom = cache(async (userId: string) =>
  (await db.user.findUnique({ where: { id: userId }, select: { sessionsValidFrom: true } }))?.sessionsValidFrom ?? null)

/**
 * The session of a page of the app or of an API route, refused when it is older than the account's
 * last password reset (User.sessionsValidFrom). Checked here rather than in the jwt callback, which
 * also runs for the public pages' header: those cost no query, and show nothing of the account.
 */
export async function auth(): Promise<Session | null> {
  const session = await nextAuth.auth() as (Session & { signedInAt?: number }) | null
  if (!session?.user?.id) return session
  const from = await sessionsValidFrom(session.user.id)
  // A token of before signedInAt existed counts as older.
  if (!from || (session.signedInAt ?? 0) >= from.getTime()) return session

  // The middleware only checks the signature: with this cookie left in place it would send the
  // visitor from /signin back to /app, for ever. A page cannot write cookies: a route does it.
  const jar = await cookies()
  const stale = jar.getAll().filter(c => SESSION_COOKIE.test(c.name))
  if (!stale.length) return null
  try {
    stale.forEach(c => jar.delete({ name: c.name, path: '/', secure: c.name.startsWith('__Secure-') }))
  } catch {
    redirect('/api/auth/expired')
  }
  return null
}
