// Everything that depends on where the site runs or who operates it, so a new domain or a new
// contact address is an environment change, not a code hunt. SITE_URL and EMAIL_FROM are
// server-only; the NEXT_PUBLIC_* values are inlined at build time and safe in client code.

/** A real Vercel deployment, production or preview, as opposed to a developer's machine. */
export const IS_DEPLOYMENT = process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview'

/** Hosts that only ever name a developer's own machine. */
export function isLocalHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1'
}

// NEXTAUTH_URL counts here only where it can be right: a localhost value on a deployment is
// .env pasted into Vercel (see auth-url-guard.ts), and would put localhost links in every email.
function nextAuthOrigin(): string {
  const value = process.env.NEXTAUTH_URL
  if (!value) return ''
  try {
    return IS_DEPLOYMENT && isLocalHost(new URL(value).hostname) ? '' : value
  } catch {
    return ''
  }
}

// Public origin used for SEO (metadataBase, sitemap, canonical URLs) and every link in emails.
// On Vercel, VERCEL_PROJECT_PRODUCTION_URL is set automatically to the project's production
// domain — the custom domain once one is attached, the *.vercel.app one until then.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  nextAuthOrigin() ||
  'http://localhost:3000'
).replace(/\/+$/, '')

// Resend only sends from a domain verified in its dashboard. Its shared onboarding@resend.dev
// sender works without one, but only delivers to the Resend account owner's own address.
// Only the address comes from the environment: the name customers see is always the brand's, even
// where EMAIL_FROM was typed with an older one.
const senderAddress = process.env.EMAIL_FROM?.match(/<([^<>]+)>/)?.[1] ?? process.env.EMAIL_FROM
export const EMAIL_FROM = `VirtuAuto <${senderAddress?.trim() || 'onboarding@resend.dev'}>`

// Shown on the legal pages, used as the reply-to of every email, and the contact form's inbox.
// The mailbox was renamed on 28/12/2026: a deployment still configured with its former address
// shows the new one. To remove once NEXT_PUBLIC_CONTACT_EMAIL is updated on Vercel.
const RETIRED_CONTACT_EMAIL = 'autostudioia@gmail.com'
const configuredContact = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim()
export const CONTACT_EMAIL =
  configuredContact && configuredContact.toLowerCase() !== RETIRED_CONTACT_EMAIL ? configuredContact : 'myvirtuauto@gmail.com'

// Booking page opened from /book-a-demo. It belongs to VirtuAuto's own Calendly account
// (myvirtuauto@gmail.com), never to Florelis': bookings and notifications must reach this inbox.
export const CALENDLY_URL = process.env.NEXT_PUBLIC_CALENDLY_URL?.trim() || 'https://calendly.com/myvirtuauto/30min'

// Server-only. The Google provider and its "Continuer avec Google" buttons exist only once the
// OAuth client is configured, rather than offering a button that fails on click.
export const GOOGLE_SIGN_IN_ENABLED = !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET

// Publisher identity, shown on the legal notice (/legal/mentions) and in the terms. Required
// before taking payments: the owner's legal name, the NIF (Portuguese tax number), the VAT
// number or the exemption that applies, and the publication director. Empty fields are not
// displayed. Read from the environment, like the rest of this file, so the owner fills them in
// Vercel without a commit; /api/health reports LEGAL_* as required until they are set. The
// legal pages are static: a change shows after the next deployment.
const ownerName = process.env.LEGAL_OWNER_NAME?.trim() || '' // nom et prénom de l'entrepreneur individuel

export const LEGAL_ENTITY = {
  tradeName:           'VirtuAuto',
  ownerName,
  taxId:               process.env.LEGAL_TAX_ID?.trim() || '', // NIF
  vat:                 process.env.LEGAL_VAT?.trim() || '', // n° de TVA intracommunautaire, ou mention d'exonération (art. 53.º CIVA)
  // An individual entrepreneur is the publication director unless someone else is named.
  publicationDirector: process.env.LEGAL_PUBLICATION_DIRECTOR?.trim() || ownerName,
  address:             ['201 Rua Saraiva de Carvalho', '1250-247 Lisbonne', 'Portugal'],
}
