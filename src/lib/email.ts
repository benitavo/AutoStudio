import { Resend } from 'resend'
import { SITE_URL, EMAIL_FROM, CONTACT_EMAIL } from './site-config'
import { db } from './db'
import { unsubscribeLinks } from './unsubscribe'
import { getTr } from '@/i18n/tr.server'
import { localizedPath, routing, type Locale } from '@/i18n/routing-config'
import type { Tr } from '@/i18n/tr-core'
import type { SubscriptionPlanId, BillingInterval } from './billing-interval'

const FROM     = EMAIL_FROM
const REPLY_TO = CONTACT_EMAIL
const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '')

let _resend: Resend | null = null
function getResend(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY)
  return _resend
}

// ── Commercial vs transactional ──────────────────────────────────────────────
// Every email is one of two kinds. Transactional mail (verification, password reset, receipts,
// the first-render welcome) is needed to use the service and always goes out. Commercial mail
// (lifecycle nudges, review requests, "credits renewed") must carry a working unsubscribe link,
// and never reach someone who opted out. Enforcing that here, in the one function every email
// passes through, means a future promotional email can't forget to.

const UNSUBSCRIBE_SLOT = '<!--UNSUBSCRIBE-->'

// RFC 8058 one-click unsubscribe: lets Gmail and Yahoo show their own "Unsubscribe" button,
// which they require from bulk senders, and which beats being marked as spam.
function unsubscribeHeaders(oneClickUrl: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${oneClickUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  }
}

// ── Generic send ─────────────────────────────────────────────────────────────

async function sendEmail(opts: {
  to: string
  subject: string
  html: string
  text: string
  /** The reader's language, for the unsubscribe line. */
  tr?: Tr
  /** Commercial email: skipped for anyone who unsubscribed, and gets an unsubscribe link. */
  marketing?: boolean
  /** Whoever the answer goes to, when it is not us. */
  replyTo?: string
}): Promise<boolean> {
  try {
    let { html, text } = opts
    let headers: Record<string, string> | undefined

    if (opts.marketing) {
      // Fails closed: if the opt-out can't be checked (unknown address, database down), the
      // email is not sent rather than risk mailing someone who asked us to stop.
      const user = await db.user.findFirst({
        where: { email: { equals: opts.to, mode: 'insensitive' } },
        select: { id: true, marketingUnsubscribedAt: true },
      })
      if (!user || user.marketingUnsubscribedAt) return false

      const links = unsubscribeLinks(user.id)
      const tr = opts.tr ?? await getTr('fr')
      const why = tr('Vous recevez cet e-mail parce que vous avez un compte VirtuAuto.')
      const stop = tr('Ne plus recevoir ces e-mails')
      html = html.replace(UNSUBSCRIBE_SLOT, `<br><br>${why}<br>
        <a href="${links.page}" style="color:#666;text-decoration:underline">${stop}</a>`)
      text = `${text}\n\n—\n${why}\n${stop} : ${links.page}`
      headers = unsubscribeHeaders(links.oneClick)
    } else {
      html = html.replace(UNSUBSCRIBE_SLOT, '')
    }

    // Without a key (local development) nothing leaves the machine: the email is logged.
    if (!process.env.RESEND_API_KEY) {
      console.log(`[email] (not sent, no RESEND_API_KEY) to=${opts.to} subject="${opts.subject}"${opts.marketing ? ' [marketing]' : ''}`)
      return false
    }

    const { error } = await getResend().emails.send({
      from:    FROM,
      replyTo: opts.replyTo ?? REPLY_TO,
      to:      opts.to,
      subject: opts.subject,
      html,
      text,
      ...(headers ? { headers } : {}),
    })
    if (error) {
      console.error('[email] send error:', error)
      return false
    }
    return true
  } catch (err) {
    console.error('[email] unexpected error:', err)
    return false
  }
}

// ── Shared layout ─────────────────────────────────────────────────────────────

function layout(content: string, lang = 'fr'): string {
  return `
<!DOCTYPE html>
<html lang="${lang}">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F2EFE6;font-family:system-ui,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F2EFE6;padding:40px 16px;table-layout:fixed">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;table-layout:fixed">
        <!-- Logo -->
        <tr><td style="padding-bottom:24px;text-align:center">
          <img src="${SITE_URL}/logo-virtuauto-symbole.png" width="40" height="40" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:8px">
          <span style="font-size:22px;font-weight:700;color:#14161A;letter-spacing:-0.5px;vertical-align:middle">VirtuAuto<span style="color:#10B26F">.</span></span>
        </td></tr>
        <!-- Card -->
        <tr><td style="background:#ffffff;border-radius:16px;padding:36px 24px;border:1px solid rgba(20,22,26,0.07)">
          ${content}
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding-top:24px;text-align:center;font-size:12px;color:#666">
          VirtuAuto · <a href="${SITE_URL}" style="color:#7A4505;text-decoration:none">${SITE_HOST}</a>${UNSUBSCRIBE_SLOT}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

const btn = (href: string, label: string) => `
  <a href="${href}" style="display:inline-block;margin-top:8px;padding:14px 28px;background:#F2A93B;color:#15171A;font-size:15px;font-weight:600;border-radius:4px;text-decoration:none">${label}</a>
`

const h1 = (text: string) =>
  `<h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#14161A;letter-spacing:-0.3px">${text}</h1>`

const p = (text: string) =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:rgba(20,22,26,0.72)">${text}</p>`

const signature = (tr: Tr) => `<p style="margin:24px 0 0;font-size:14px;color:#666">${tr('L\'équipe VirtuAuto')}</p>`

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// ── The reader's language ────────────────────────────────────────────────────

/** The language an account's emails are written in (User.locale); French when it is not known. */
export async function userLocale(userId: string | null | undefined): Promise<Locale> {
  const user = userId ? await db.user.findUnique({ where: { id: userId }, select: { locale: true } }).catch(() => null) : null
  return asLocale(user?.locale)
}
export function asLocale(value: string | null | undefined): Locale {
  return routing.locales.find(l => l === value) ?? 'fr'
}

// ── A letter ─────────────────────────────────────────────────────────────────
// Every email about the account has one shape: a title, a greeting, a few plain sentences, one button.
// Its plain-text version is written from the same words.

async function sendLetter(to: string, tr: Tr, opts: {
  subject: string
  title?: string
  name?: string | null
  body: string[]
  image?: { url: string; alt: string }
  button?: { url: string; label: string }
  after?: string
  marketing?: boolean
}): Promise<boolean> {
  const first = opts.name?.trim().split(/\s+/)[0]
  const hello = first ? tr('Bonjour {0},', [first]) : tr('Bonjour,')
  const { image, button, after, body } = opts
  return sendEmail({
    to,
    tr,
    marketing: opts.marketing,
    subject: opts.subject,
    text: [hello, ...body, button && `${button.label} → ${button.url}`, after, tr('L\'équipe VirtuAuto')].filter(Boolean).join('\n\n'),
    html: layout(`
      ${h1(escapeHtml(opts.title ?? opts.subject))}
      ${image ? `<div style="text-align:center;margin:0 0 20px"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}" style="max-width:100%;border-radius:12px;border:1px solid rgba(20,22,26,0.08)"></div>` : ''}
      ${[hello, ...body].map(line => p(escapeHtml(line))).join('')}
      ${button ? `<div style="text-align:center;margin:28px 0">${btn(escapeHtml(button.url), `${escapeHtml(button.label)} →`)}</div>` : ''}
      ${after ? p(escapeHtml(after)) : ''}
      ${signature(tr)}
    `, tr.locale),
  })
}

const CREATE_URL = `${SITE_URL}/app/create`

// ── 1. First render ──────────────────────────────────────────────────────────
// Sent by the first successful render (api/background-swap), not by the sign-up.

export async function sendWelcomeEmail(to: string, name: string, imageUrl: string | undefined, locale: Locale) {
  const tr = await getTr(locale)
  // Without a Blob store (local development) a render is a data URI, which no mailbox shows.
  const shown = imageUrl?.startsWith('https:') ? imageUrl : undefined
  return sendLetter(to, tr, {
    subject: tr('Votre premier rendu est prêt'),
    name,
    image: shown ? { url: shown, alt: tr('Votre premier rendu') } : undefined,
    body: [tr('Voici votre voiture dans son nouveau décor. Téléchargez l’image pour votre annonce, ou essayez un autre décor.')],
    button: { url: CREATE_URL, label: tr('Créer un autre rendu') },
    after: tr('Une question ? Répondez simplement à cet e-mail.'),
  })
}

// ── 2. Receipt ───────────────────────────────────────────────────────────────

export interface InvoiceData {
  invoiceNumber: string
  /** What was paid for: a pack of credits, or a subscription's new period. */
  bought: { credits: number } | { plan: SubscriptionPlanId; interval: BillingInterval }
  amountCents: number | null
  /** Stripe's page of the invoice. */
  receiptUrl?: string
}

const PLAN_NAME: Record<SubscriptionPlanId, string> = { MINI: 'Mini', ESSENTIAL: 'Essentiel', PRO: 'Pro', BUSINESS: 'Business' }

export async function sendInvoiceEmail(to: string, invoice: InvoiceData, locale: Locale) {
  const tr = await getTr(locale)
  const { invoiceNumber, bought, receiptUrl } = invoice
  const date = longDate(new Date(), tr)
  const what = 'credits' in bought
    ? tr('Pack de {0} crédits', [bought.credits.toLocaleString(tr.intl)])
    : bought.interval === 'year' ? tr('Abonnement {0}, renouvellement annuel', [tr(PLAN_NAME[bought.plan])]) : tr('Abonnement {0}, renouvellement mensuel', [tr(PLAN_NAME[bought.plan])])
  const amount = invoice.amountCents == null ? '–' : (invoice.amountCents / 100).toLocaleString(tr.intl, { style: 'currency', currency: 'EUR' })
  const rows = [[tr('Numéro'), invoiceNumber], [tr('Date'), date], [tr('Description'), what], [tr('Total'), amount]]
  return sendEmail({
    to,
    tr,
    subject: tr('Votre reçu VirtuAuto : {0}', [invoiceNumber]),
    text: `${tr('Merci pour votre achat. En voici le récapitulatif.')}\n\n${rows.map(r => r.join(' : ')).join('\n')}\n\n${receiptUrl ? `${tr('Télécharger la facture')} : ${receiptUrl}\n\n` : ''}${tr('L\'équipe VirtuAuto')}`,
    html: layout(`
      ${h1(tr('Votre reçu de paiement'))}
      ${p(tr('Merci pour votre achat. En voici le récapitulatif.'))}
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border-collapse:collapse">
        ${rows.map(([name, value], i) => {
          const last = i === rows.length - 1
          const cell = `padding:10px 0;font-size:${last ? 16 : 14}px;${last ? 'font-weight:700;' : ''}`
          return `<tr${last ? '' : ' style="border-bottom:1px solid #eee"'}><td style="${cell}color:${last ? '#14161A' : '#666'}">${escapeHtml(name)}</td><td style="${cell}color:#14161A;text-align:right">${escapeHtml(value)}</td></tr>`
        }).join('')}
      </table>
      ${receiptUrl ? `<div style="text-align:center;margin:24px 0">${btn(escapeHtml(receiptUrl), `${tr('Télécharger la facture')} →`)}</div>` : ''}
      ${p(tr('Pour toute question sur votre facture, répondez à cet e-mail.'))}
      ${signature(tr)}
    `, tr.locale),
  })
}

function longDate(date: Date, tr: Tr): string {
  return date.toLocaleDateString(tr.intl, { day: 'numeric', month: 'long', year: 'numeric' })
}

// ── 3. Email de vérification d'adresse ──────────────────────────────────────

export async function sendVerificationEmail(to: string, verifyLink: string) {
  // In the language of the request that asks for it (sign-up, resend).
  const tr = await getTr()
  await sendEmail({
    to,
    subject: tr('Vérifiez votre adresse email — VirtuAuto'),
    text: `${tr('Cliquez sur le bouton ci-dessous pour activer votre compte. Ce lien est valable 24 heures.')}\n${verifyLink}\n\n${tr('Si vous n\'avez pas créé de compte VirtuAuto, ignorez simplement cet email.')}\n\n${tr('L\'équipe VirtuAuto')}`,
    html: layout(`
      ${h1(tr('Confirmez votre adresse email'))}
      ${p(tr('Cliquez sur le bouton ci-dessous pour activer votre compte. Ce lien est valable 24 heures.'))}
      <div style="text-align:center;margin:28px 0">
        ${btn(verifyLink, `${tr('Confirmer mon adresse email')} →`)}
      </div>
      ${p(tr('Si vous n\'avez pas créé de compte VirtuAuto, ignorez simplement cet email.'))}
      <p style="margin:24px 0 0;font-size:13px;color:#666">${tr('Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :')}<br><span style="word-break:break-all">${verifyLink}</span></p>
    `, tr.locale),
  })
}

// ── 4. Email de réinitialisation de mot de passe ─────────────────────────────

export async function sendPasswordResetEmail(to: string, resetLink: string) {
  const tr = await getTr()
  await sendEmail({
    to,
    subject: tr('Réinitialiser votre mot de passe VirtuAuto'),
    text: `${tr('Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Ce lien est valable 1 heure.')}\n${resetLink}\n\n${tr('Si vous n\'avez pas fait cette demande, ignorez simplement cet email : votre mot de passe ne changera pas.')}\n\n${tr('L\'équipe VirtuAuto')}`,
    html: layout(`
      ${h1(tr('Réinitialisation du mot de passe'))}
      ${p(tr('Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Ce lien est valable 1 heure.'))}
      <div style="text-align:center;margin:28px 0">
        ${btn(resetLink, `${tr('Réinitialiser mon mot de passe')} →`)}
      </div>
      ${p(tr('Si vous n\'avez pas fait cette demande, ignorez simplement cet email : votre mot de passe ne changera pas.'))}
      <p style="margin:24px 0 0;font-size:13px;color:#666">${tr('Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :')}<br><span style="word-break:break-all">${resetLink}</span></p>
    `, tr.locale),
  })
}

// ── 5. The free plan's credits renewed ───────────────────────────────────────
// Free plan only: a paid renewal has its own receipt.

export async function sendCreditsResetEmail(to: string, opts: { credits: number; name?: string }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('Vos {0} crédits du mois sont disponibles', [opts.credits]),
    name: opts.name,
    body: [
      tr('Vos crédits gratuits du mois viennent d’être renouvelés.'),
      tr('Profitez-en pour mettre en valeur une nouvelle voiture, ou pour essayer un autre décor.'),
    ],
    button: { url: CREATE_URL, label: tr('Créer un rendu') },
  })
}

// ── 6. Quiet for two weeks ───────────────────────────────────────────────────
// Once per account (User.reactivationSentAt), and only with credits left to use.

export async function sendReactivationEmail(to: string, opts: { name?: string; credits: number }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('De nouvelles voitures à mettre en ligne ?'),
    name: opts.name,
    body: [
      tr('Cela fait deux semaines que vous n’avez pas créé de rendu sur VirtuAuto.'),
      opts.credits === 1 ? tr('Il vous reste 1 crédit, prêt pour votre prochaine voiture.') : tr('Il vous reste {0} crédits, prêts pour vos prochaines voitures.', [opts.credits.toLocaleString(tr.intl)]),
    ],
    button: { url: CREATE_URL, label: tr('Créer un rendu') },
  })
}

// ── 7. Review request ────────────────────────────────────────────────────────
// Once (Workspace.reviewRequestedAt), after three renders.

export async function sendReviewRequestEmail(to: string, opts: { name?: string }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('Un avis sur VirtuAuto ?'),
    name: opts.name,
    body: [tr('Vous avez déjà créé plusieurs rendus. Votre avis, deux minutes, aiderait d’autres professionnels de l’automobile à se décider. Il n’est publié qu’avec votre accord.')],
    button: { url: `${SITE_URL}/app/review`, label: tr('Donner mon avis') },
  })
}

// ── 8. Out of credits ────────────────────────────────────────────────────────
// Sent when a render takes the last one (credits.ts), once per period.

export async function sendCreditsExhaustedEmail(to: string, opts: { name?: string; paying: boolean }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('Vous avez utilisé tous vos crédits'),
    name: opts.name,
    body: [opts.paying
      ? tr('Vous avez utilisé les crédits de votre formule. Rechargez, ou passez à la formule supérieure.')
      : tr('Vous avez utilisé vos crédits gratuits du mois. Avec un abonnement, vous continuez tout de suite, sans engagement.')],
    button: opts.paying
      ? { url: `${SITE_URL}/app/billing?topup=1`, label: tr('Recharger mes crédits') }
      : { url: `${SITE_URL}/app/billing?upgrade=1`, label: tr('Voir les formules') },
  })
}

// ── 9. Still out of credits, two days later ──────────────────────────────────

export async function sendCreditsExhaustedFollowupEmail(to: string, opts: { name?: string; paying: boolean }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('Vos rendus vous attendent'),
    name: opts.name,
    body: [
      tr('Vos rendus sont toujours dans votre espace. Téléchargez ceux que vous voulez garder : les autres sont effacés après 30 jours.'),
      opts.paying ? tr('Pour continuer sans attendre votre renouvellement, rechargez vos crédits : ceux que vous achetez n’expirent jamais.') : tr('Pour en créer d’autres, un abonnement ajoute vos crédits immédiatement.'),
    ],
    button: opts.paying
      ? { url: `${SITE_URL}/app/billing?topup=1`, label: tr('Recharger mes crédits') }
      : { url: `${SITE_URL}/app/billing?upgrade=1`, label: tr('Voir les formules') },
  })
}

// ── 10. No render yet, the next day ──────────────────────────────────────────

export async function sendActivationNudgeEmail(to: string, opts: { name?: string }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('Une photo suffit pour commencer'),
    name: opts.name,
    body: [
      tr('Votre compte VirtuAuto est prêt, mais vous n’avez pas encore de rendu.'),
      tr('Une seule photo de voiture suffit : le résultat arrive en une minute environ, et vos premiers crédits sont offerts.'),
    ],
    button: { url: CREATE_URL, label: tr('Essayer avec ma photo') },
  })
}

// ── 11. No render yet, last reminder ─────────────────────────────────────────
// The smallest step there is: looking at an example. Nothing is sent after it.

export async function sendFinalActivationNudgeEmail(to: string, opts: { name?: string }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    marketing: true,
    subject: tr('Voyez un exemple, sans rien importer'),
    name: opts.name,
    body: [tr('Pas encore eu le temps d’essayer ? Regardez d’abord des voitures avant et après, sans importer de photo.')],
    button: { url: `${SITE_URL}${localizedPath('/', locale)}#exemples`, label: tr('Voir des exemples') },
    after: tr('Vos crédits offerts vous attendent dans votre espace.'),
  })
}

// ── 12. A renewal the card refused ───────────────────────────────────────────

export async function sendPaymentFailedEmail(to: string, opts: { payUrl?: string }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    subject: tr('Votre paiement n’est pas passé'),
    body: [
      tr('Le renouvellement de votre abonnement VirtuAuto a été refusé par votre banque.'),
      tr('Mettez à jour votre carte pour recevoir vos crédits. Vos rendus et vos crédits achetés restent à vous.'),
    ],
    button: { url: opts.payUrl ?? `${SITE_URL}/app/billing`, label: tr('Régler ma facture') },
    after: tr('Si vous venez de le faire, ignorez cet e-mail.'),
  })
}

// ── 13. A cancellation, confirmed ────────────────────────────────────────────

export async function sendCancellationEmail(to: string, opts: { endsAt: Date | null }, locale: Locale) {
  const tr = await getTr(locale)
  return sendLetter(to, tr, {
    subject: tr('Votre abonnement est annulé'),
    body: [
      opts.endsAt ? tr('Votre abonnement s’arrêtera le {0}. Aucun autre paiement ne sera prélevé.', [longDate(opts.endsAt, tr)]) : tr('Votre abonnement s’arrêtera à la fin de la période payée. Aucun autre paiement ne sera prélevé.'),
      tr('D’ici là, rien ne change. Vos crédits achetés restent à vous. Les crédits mensuels non utilisés s’arrêtent à cette date.'),
    ],
    button: { url: `${SITE_URL}/app/billing`, label: tr('Voir mon abonnement') },
    after: tr('Vous avez changé d’avis ? Vous pouvez reprendre votre abonnement à tout moment avant cette date.'),
  })
}

// ── Alerte exploitation : webhook Stripe en retard ou cassé ──────────────────
// Envoyée par /api/billing/fulfill quand le filet de sécurité a dû créditer un compte lui-même,
// longtemps après le paiement : le client a ce qu'il a payé, mais tant que le webhook est cassé,
// les renouvellements et les annulations ne sont rattrapés par rien. Destinataire :
// OPS_ALERT_EMAIL, sinon l'adresse de contact.
export async function sendWebhookFallbackAlert(opts: {
  customerEmail: string | null
  sessionId: string
  mode: string
  secondsSinceCheckout: number
  creditsGranted: number
}) {
  const minutes = Math.round(opts.secondsSinceCheckout / 60)
  await sendEmail({
    to: process.env.OPS_ALERT_EMAIL || CONTACT_EMAIL,
    subject: `[VirtuAuto] Webhook Stripe en échec — paiement rattrapé automatiquement`,
    text: `Le filet de sécurité post-paiement a dû créditer un compte lui-même : le webhook Stripe n'était toujours pas passé ${minutes} minute(s) après le paiement.\n\nClient : ${opts.customerEmail ?? 'inconnu'}\nSession : ${opts.sessionId}\nType : ${opts.mode}\nCrédits accordés : ${opts.creditsGranted}\n\nLe client a bien reçu ce qu'il a payé. Vérifie l'endpoint webhook dans Stripe (Developers > Webhooks) : tant qu'il est cassé, les renouvellements et les annulations ne sont rattrapés par rien.`,
    html: layout(`
      ${h1('Webhook Stripe en échec')}
      ${p(`Le filet de sécurité post-paiement a dû créditer un compte lui-même : le webhook Stripe n'était toujours pas passé <strong>${minutes} minute(s)</strong> après le paiement.`)}
      ${p(`Client : <strong>${opts.customerEmail ?? 'inconnu'}</strong><br>Session : <code>${opts.sessionId}</code><br>Type : ${opts.mode}<br>Crédits accordés : ${opts.creditsGranted}`)}
      ${p("Le client a bien reçu ce qu'il a payé. En revanche, vérifie l'endpoint webhook dans Stripe — tant qu'il est cassé, les renouvellements et les annulations ne sont rattrapés par rien.")}
      <div style="text-align:center;margin:28px 0">
        ${btn('https://dashboard.stripe.com/webhooks', 'Ouvrir Stripe →')}
      </div>
    `),
  })
}

// ── Message d'un acheteur ─────────────────────────────────────────────────────
// Laissé sur la page publique d'une voiture (/v/<slug>). « Répondre » écrit à l'acheteur.

export async function sendVehicleLeadEmail(to: string, lead: { car: string; name: string; email: string | null; phone: string | null; message: string; sheetUrl: string }, locale: Locale) {
  const tr = await getTr(locale)
  const rows = [[tr('Nom'), lead.name], [tr('Téléphone'), lead.phone], [tr('E-mail'), lead.email]].filter((r): r is [string, string] => !!r[1])
  return sendEmail({
    to,
    replyTo: lead.email ?? undefined,
    subject: tr('Un acheteur s’intéresse à : {0}', [lead.car]),
    text: `${tr('Un acheteur s’intéresse à : {0}', [lead.car])}\n\n${rows.map(r => r.join(' : ')).join('\n')}\n\n${lead.message}\n\n${lead.sheetUrl}`,
    html: layout(`
      ${h1(tr('Un acheteur s’intéresse à : {0}', [escapeHtml(lead.car)]))}
      ${p(rows.map(([k, v]) => `${k} : <strong>${escapeHtml(v)}</strong>`).join('<br>'))}
      ${lead.message ? p(escapeHtml(lead.message).replace(/\n/g, '<br>')) : ''}
      <div style="text-align:center;margin:28px 0">
        ${btn(lead.sheetUrl, `${tr('Voir la fiche')} →`)}
      </div>
    `, tr.locale),
  })
}
