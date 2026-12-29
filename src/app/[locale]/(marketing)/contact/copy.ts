// The contact form's texts, in the two languages the page is written in.

export interface ContactCopy {
  /** What the team receives (always French), and what the visitor reads. */
  subjects: readonly (readonly [value: string, label: string])[]
  firstName: string
  lastName: string
  email: string
  emailExample: string
  subject: string
  chooseSubject: string
  message: string
  required: string
  send: string
  sending: string
  sent: string
  /** Before and after the visitor's address. */
  reply: readonly [string, string]
  failed: string
  /** The API answers in French: its messages in this language. */
  errors: Record<string, string>
}

const SUBJECTS = ['Demande commerciale', 'Support technique', 'Partenariat', 'Presse et médias', 'Autre'] as const
const SUBJECTS_DE = ['Anfrage an den Vertrieb', 'Technischer Support', 'Partnerschaft', 'Presse und Medien', 'Sonstiges']

export const CONTACT_COPY: Record<'fr' | 'de', ContactCopy> = {
  fr: {
    subjects: SUBJECTS.map(s => [s, s]),
    firstName: 'Prénom',
    lastName: 'Nom',
    email: 'Email',
    emailExample: 'vous@garage.fr',
    subject: 'Sujet',
    chooseSubject: 'Choisissez un sujet',
    message: 'Message',
    required: '(requis)',
    send: 'Envoyer le message',
    sending: 'Envoi en cours…',
    sent: 'Message envoyé.',
    reply: ["Nous vous répondons à l'adresse ", '.'],
    failed: "Le message n'a pas pu être envoyé. Réessayez dans un instant.",
    errors: {},
  },
  de: {
    subjects: SUBJECTS.map((s, i) => [s, SUBJECTS_DE[i]]),
    firstName: 'Vorname',
    lastName: 'Nachname',
    email: 'E-Mail',
    emailExample: 'name@autohaus.de',
    subject: 'Betreff',
    chooseSubject: 'Wählen Sie einen Betreff',
    message: 'Nachricht',
    required: '(erforderlich)',
    send: 'Nachricht senden',
    sending: 'Wird gesendet…',
    sent: 'Nachricht gesendet.',
    reply: ['Wir antworten Ihnen an ', '.'],
    failed: 'Die Nachricht konnte nicht gesendet werden. Versuchen Sie es gleich noch einmal.',
    errors: {
      'Champs requis manquants.': 'Bitte füllen Sie die erforderlichen Felder aus.',
      'Adresse e-mail invalide.': 'Ungültige E-Mail-Adresse.',
      'Le champ « Prénom » est trop long.': 'Das Feld „Vorname“ ist zu lang.',
      'Le champ « Nom » est trop long.': 'Das Feld „Nachname“ ist zu lang.',
      'Le champ « E-mail » est trop long.': 'Das Feld „E-Mail“ ist zu lang.',
      'Le champ « Message » est trop long.': 'Das Feld „Nachricht“ ist zu lang.',
      'Trop de messages envoyés. Réessayez dans une heure ou écrivez-nous directement par e-mail.': 'Zu viele Nachrichten gesendet. Versuchen Sie es in einer Stunde erneut oder schreiben Sie uns direkt per E-Mail.',
      "L'envoi du message a échoué. Réessayez plus tard ou écrivez-nous directement par e-mail.": 'Die Nachricht konnte nicht gesendet werden. Versuchen Sie es später erneut oder schreiben Sie uns direkt per E-Mail.',
    },
  },
}
