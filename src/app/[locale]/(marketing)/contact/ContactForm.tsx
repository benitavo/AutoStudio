'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CONTACT_COPY } from './copy'

type Status = 'idle' | 'loading' | 'success' | 'error'

// The contact form posts to /api/contact, which emails the team (rate-limited, validated there;
// its error messages are in French, translated by copy.ts for the German page).
export function ContactForm({ locale }: { locale: 'fr' | 'de' }) {
  const copy = CONTACT_COPY[locale]
  const params = useSearchParams()
  const isEnterprise = params.get('type') === 'enterprise'

  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [sujet, setSujet] = useState(isEnterprise ? 'Demande commerciale' : '')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errMsg, setErrMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus('loading')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prenom, nom, email, sujet, message }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(copy.errors[d.error] ?? (locale === 'fr' ? d.error : null) ?? copy.failed)
      }
      setStatus('success')
    } catch (err) {
      // A lost connection throws the browser's own message, in English.
      setErrMsg(err instanceof Error && !(err instanceof TypeError) ? err.message : copy.failed)
      setStatus('error')
    }
  }

  if (status === 'success') {
    return (
      <div role="status" className="rounded-card border border-as-line bg-as-surface p-8">
        <h2 className="font-display text-2xl font-extrabold text-ink">{copy.sent}</h2>
        <p className="mt-2 text-as-muted">{copy.reply[0]}{email}{copy.reply[1]}</p>
      </div>
    )
  }

  const field = 'mt-1.5 block w-full rounded-card border border-as-muted/40 bg-white px-4 py-3 text-base text-ink placeholder:text-as-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-as-action/40'
  const label = 'text-sm font-semibold text-ink'

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-prenom" className={label}>{copy.firstName} <span className="font-normal text-as-muted">{copy.required}</span></label>
          <input id="contact-prenom" required autoComplete="given-name" value={prenom} onChange={e => setPrenom(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor="contact-nom" className={label}>{copy.lastName}</label>
          <input id="contact-nom" autoComplete="family-name" value={nom} onChange={e => setNom(e.target.value)} className={field} />
        </div>
      </div>
      <div>
        <label htmlFor="contact-email" className={label}>{copy.email} <span className="font-normal text-as-muted">{copy.required}</span></label>
        <input id="contact-email" required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={field} placeholder={copy.emailExample} />
      </div>
      <div>
        <label htmlFor="contact-sujet" className={label}>{copy.subject}</label>
        <select id="contact-sujet" value={sujet} onChange={e => setSujet(e.target.value)} className={field}>
          <option value="">{copy.chooseSubject}</option>
          {copy.subjects.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="contact-message" className={label}>{copy.message} <span className="font-normal text-as-muted">{copy.required}</span></label>
        <textarea id="contact-message" required rows={6} value={message} onChange={e => setMessage(e.target.value)} className={`${field} resize-y`} />
      </div>
      {status === 'error' && (
        <p role="alert" className="rounded-card border border-[#E9B7B0] bg-[#FDF1EF] px-4 py-3 text-sm text-[#8A2A1C]">{errMsg}</p>
      )}
      <button type="submit" disabled={status === 'loading'} className="btn btn-primary btn-lg self-start disabled:cursor-not-allowed disabled:opacity-60">
        {status === 'loading' ? copy.sending : copy.send}
      </button>
    </form>
  )
}
