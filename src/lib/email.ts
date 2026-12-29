import { Resend } from 'resend'
import { SITE_URL, EMAIL_FROM, CONTACT_EMAIL } from './site-config'
import { db } from './db'
import { unsubscribeLinks } from './unsubscribe'
import { getTr } from '@/i18n/tr.server'
import type { Locale } from '@/i18n/routing-config'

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
      html = html.replace(UNSUBSCRIBE_SLOT, `<br><br>Vous recevez cet email parce que vous avez un compte VirtuAuto.<br>
        <a href="${links.page}" style="color:#666;text-decoration:underline">Ne plus recevoir ces emails</a>`)
      text = `${text}\n\n—\nVous recevez cet email parce que vous avez un compte VirtuAuto.\nNe plus recevoir ces emails : ${links.page}`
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
          <span style="font-size:22px;font-weight:700;color:#14161A;letter-spacing:-0.5px">VirtuAuto<span style="color:#10B26F">.</span></span>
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

// ── 1. Email du "moment magique" ──────────────────────────────────────────────
// Déclenché par le tout premier rendu réussi (voir /api/background-swap), pas par
// l'inscription ou la vérification d'e-mail — on réagit à l'action, pas au compte.
// Capitalise sur l'émotion pendant qu'elle est là plutôt que d'attendre un batch.

export async function sendWelcomeEmail(to: string, name: string, imageUrl?: string) {
  const displayName = name.split(' ')[0] || name

  await sendEmail({
    to,
    subject: 'Votre premier rendu est prêt ✨',
    text: `Bonjour ${displayName},\n\nVoici votre tout premier rendu VirtuAuto — votre véhicule avec un nouvel arrière-plan en quelques secondes.\n\nVoir mon espace → ${SITE_URL}/app\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1(`Bravo, ${displayName} — voici votre premier rendu 👋`)}
      ${imageUrl ? `<div style="text-align:center;margin:0 0 20px"><img src="${imageUrl}" alt="Votre rendu" style="max-width:100%;border-radius:12px;border:1px solid rgba(20,22,26,0.08)"></div>` : ''}
      ${p('Votre véhicule avec un nouvel arrière-plan, généré en quelques secondes. Téléchargez-le pour votre annonce, ou essayez un autre décor.')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/editor`, 'Créer un nouveau rendu →')}
      </div>
      ${p('Si vous avez des questions, répondez simplement à cet email.')}
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 2. Email de facture ───────────────────────────────────────────────────────

export interface InvoiceData {
  invoiceNumber: string   // ex: "INV-2024-001"
  date: string            // ex: "17 juillet 2026"
  description: string     // ex: "Plan Starter — 500 crédits"
  amountEur: string       // ex: "49,00 €"
  receiptUrl?: string     // lien Stripe vers la facture PDF
}

export async function sendInvoiceEmail(to: string, invoice: InvoiceData) {
  const { invoiceNumber, date, description, amountEur, receiptUrl } = invoice

  await sendEmail({
    to,
    subject: `Votre reçu VirtuAuto — ${invoiceNumber}`,
    text: `Bonjour,\n\nVoici votre reçu pour votre achat du ${date}.\n\nDescription : ${description}\nMontant : ${amountEur}\nNuméro : ${invoiceNumber}\n\n${receiptUrl ? `Télécharger la facture : ${receiptUrl}\n\n` : ''}Merci de votre confiance.\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Votre reçu de paiement')}
      ${p(`Merci pour votre achat du <strong>${date}</strong>. Voici le récapitulatif :`)}
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border-collapse:collapse">
        <tr style="border-bottom:1px solid #eee">
          <td style="padding:10px 0;font-size:14px;color:#666">Numéro</td>
          <td style="padding:10px 0;font-size:14px;color:#14161A;text-align:right">${invoiceNumber}</td>
        </tr>
        <tr style="border-bottom:1px solid #eee">
          <td style="padding:10px 0;font-size:14px;color:#666">Description</td>
          <td style="padding:10px 0;font-size:14px;color:#14161A;text-align:right">${description}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;font-size:16px;font-weight:700;color:#14161A">Total</td>
          <td style="padding:10px 0;font-size:16px;font-weight:700;color:#14161A;text-align:right">${amountEur}</td>
        </tr>
      </table>
      ${receiptUrl ? `<div style="text-align:center;margin:24px 0">${btn(receiptUrl, 'Télécharger la facture →')}</div>` : ''}
      ${p('Pour toute question sur votre facture, répondez à cet email.')}
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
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

// ── 5. Email de renouvellement des crédits gratuits ──────────────────────────
// Plan FREE uniquement : les renouvellements payants ont déjà leur propre e-mail
// de facture (sendInvoiceEmail), qui mentionne déjà le renouvellement — en envoyer
// un second ici pour les abonnés payants ferait doublon.

export async function sendCreditsResetEmail(to: string, opts: { credits: number; name?: string }) {
  const { credits, name } = opts
  const displayName = name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: `Vos ${credits} crédits du mois sont disponibles`,
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nVos ${credits} crédits gratuits du mois viennent d'être renouvelés.\n\nGénérer un rendu → ${SITE_URL}/app/editor\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1(`${credits} crédits vous attendent`)}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, vos crédits gratuits du mois viennent d'être renouvelés.`)}
      ${p('Profitez-en pour générer un nouveau rendu ou essayer un style que vous n\'avez pas encore testé.')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/editor`, 'Générer un rendu →')}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 6. Email de réactivation ─────────────────────────────────────────────────
// Envoyé une fois qu'un espace de travail n'a produit aucun rendu depuis 14 jours,
// pour rappeler que des crédits gratuits sont peut-être encore disponibles.

export async function sendReactivationEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Votre stock mérite de meilleures photos',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nÇa fait un moment que vous n'avez pas généré de rendu sur VirtuAuto. Vos crédits du mois sont peut-être encore disponibles.\n\nGénérer un rendu → ${SITE_URL}/app/editor\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('On ne vous a pas revu récemment')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, ça fait un moment que vous n'avez pas généré de rendu sur VirtuAuto.`)}
      ${p('Si vous avez de nouveaux véhicules à mettre en ligne, vos crédits du mois sont peut-être encore disponibles.')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/editor`, 'Générer un rendu →')}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 7. Email de demande d'avis ────────────────────────────────────────────────
// Envoyé une fois (voir Workspace.reviewRequestedAt) qu'un espace de travail a
// produit 3 rendus — assez d'usage réel pour avoir un avis à donner.

export async function sendReviewRequestEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Un avis sur VirtuAuto ?',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nVous utilisez VirtuAuto depuis quelques rendus déjà — votre avis nous aiderait à faire découvrir l'outil à d'autres concessions.\n\nDonner mon avis (2 minutes) → ${SITE_URL}/app/review\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Votre avis compte')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, vous utilisez VirtuAuto depuis quelques rendus déjà.`)}
      ${p('Un avis de votre part — deux minutes, avec possibilité d\'affichage public — aiderait d\'autres concessions à découvrir l\'outil.')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/review`, 'Donner mon avis →')}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 8. Email de découverte (2ᵉ rendu) ─────────────────────────────────────────
// Déclenché par le 2ᵉ rendu réussi — construire l'habitude avant d'atteindre le
// plafond de crédits, en pointant vers une fonctionnalité pas encore essayée.

export async function sendFeatureDiscoveryEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Et si vous transformiez ce rendu en vidéo ?',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nVous avez déjà généré 2 rendus — essayez maintenant la vidéo avant/après ou le kit marketing pour publier directement sur vos réseaux.\n\nDécouvrir → ${SITE_URL}/app/editor\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Deux rendus déjà — allons plus loin')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, vous commencez à prendre en main VirtuAuto.`)}
      ${p('Saviez-vous que vous pouvez aussi générer une vidéo avant/après, ou transformer un rendu en contenu prêt à publier sur Instagram et Facebook ?')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/editor`, 'Essayer maintenant →')}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 9. Email crédits épuisés ───────────────────────────────────────────────────
// Déclenché quand une déduction échoue faute de crédits, pour un espace de travail
// qui a déjà un vrai usage derrière lui — le signal d'intention le plus fort du
// cycle. Envoyé le jour même (voir deductCredits dans src/lib/credits.ts).

export async function sendCreditsExhaustedEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Vous avez utilisé tous vos crédits',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nVous avez utilisé tous vos crédits gratuits ce mois-ci — signe que VirtuAuto vous est utile. Avec un abonnement, un rendu revient à moins d'1 €, contre 30 à 80€ pour un studio photo mobile ou un photographe automobile.\n\nVoir l'abonnement Essentiel → ${SITE_URL}/app/billing?upgrade=1\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Vous avez utilisé tous vos crédits')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, vous avez épuisé vos crédits gratuits de ce mois — c'est plutôt bon signe, ça veut dire que VirtuAuto vous sert vraiment.`)}
      ${p("Avec un abonnement, chaque rendu revient à moins d'1 € — contre 30 à 80€ pour un studio photo mobile ou un photographe automobile.")}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/billing?upgrade=1`, "Voir l'abonnement Essentiel →")}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 10. Email de relance crédits épuisés (J+2) ────────────────────────────────

export async function sendCreditsExhaustedFollowupEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Votre travail est toujours là',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nVos rendus précédents sont toujours dans votre espace VirtuAuto. Dès que vous êtes prêt, un abonnement débloque de nouveaux crédits immédiatement.\n\nVoir les plans → ${SITE_URL}/app/billing\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Votre travail est toujours là')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, vos rendus précédents sont toujours disponibles dans votre espace.`)}
      ${p('Dès que vous êtes prêt à continuer, un abonnement débloque de nouveaux crédits immédiatement.')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/billing`, 'Voir les plans →')}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 11. Email de relance précoce (jamais activé, J+1) ─────────────────────────
// Pour les comptes créés depuis ~1 jour sans aucun rendu — réduire la friction,
// pas relancer un usage qui n'a jamais eu lieu.

export async function sendActivationNudgeEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Une photo suffit pour commencer',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nVous vous êtes inscrit sur VirtuAuto mais n'avez pas encore essayé — une seule photo de véhicule suffit pour voir le résultat en 60 secondes.\n\nEssayer maintenant → ${SITE_URL}/app/editor\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Une photo suffit pour commencer')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, vous vous êtes inscrit sur VirtuAuto mais n'avez pas encore essayé.`)}
      ${p('Une seule photo de véhicule suffit pour voir un rendu transformé en 60 secondes — sans engagement, gratuitement.')}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/app/editor`, 'Essayer maintenant →')}
      </div>
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
  })
}

// ── 12. Email de relance finale (jamais activé, J+3-4) ────────────────────────
// Dernière tentative, geste le plus réduit possible : voir un exemple plutôt que
// d'importer sa propre photo. Aucune autre relance après celle-ci.

export async function sendFinalActivationNudgeEmail(to: string, opts: { name?: string }) {
  const displayName = opts.name?.split(' ')[0] || null

  await sendEmail({
    to,
    marketing: true,
    subject: 'Un exemple en 10 secondes, sans importer de photo',
    text: `Bonjour${displayName ? ` ${displayName}` : ''},\n\nPas encore essayé VirtuAuto ? Voyez un exemple de transformation sans même importer de photo.\n\nVoir un exemple → ${SITE_URL}/#galerie\n\nL'équipe VirtuAuto`,
    html: layout(`
      ${h1('Voyez un exemple, sans rien importer')}
      ${p(`Bonjour${displayName ? ` ${displayName}` : ''}, si le temps vous a manqué jusqu'ici, voici un raccourci : quelques exemples de transformations réelles, sans avoir besoin d'importer votre propre photo.`)}
      <div style="text-align:center;margin:28px 0">
        ${btn(`${SITE_URL}/#galerie`, 'Voir des exemples →')}
      </div>
      ${p('Et si vous préférez essayer directement avec votre propre véhicule, ça reste à un clic.')}
      <p style="margin:24px 0 0;font-size:14px;color:#666">L'équipe VirtuAuto</p>
    `),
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

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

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
