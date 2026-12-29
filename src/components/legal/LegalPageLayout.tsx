import { Breadcrumbs } from '@/components/site/Article'

// The legal pages: one reading column, numbered sections, the date of the last update.
// `source`: for a translation, the French page it was made from.
export function LegalPageLayout({ title, updated, locale = 'fr', source, children }: { title: string; updated: string; locale?: 'fr' | 'de'; source?: string; children: React.ReactNode }) {
  const de = locale === 'de'
  return (
    <div className="page-container max-w-3xl pb-20 pt-8">
      <Breadcrumbs items={[{ href: '/', label: de ? 'Start' : 'Accueil' }, { label: title }]} label={de ? 'Brotkrumennavigation' : undefined} />
      <h1 className="font-display mt-8 text-[clamp(2rem,4.5vw,3rem)] font-extrabold leading-[1.02] text-ink [overflow-wrap:anywhere] hyphens-auto">{title}</h1>
      <p className="mt-3 text-sm text-as-muted">{de ? 'Zuletzt aktualisiert:' : 'Dernière mise à jour :'} {updated}</p>
      {source && (
        <p className="mt-1 text-sm text-as-muted">
          Übersetzung der <a href={source} hrefLang="fr" className="underline underline-offset-2 hover:text-ink">französischen Originalfassung</a>.
        </p>
      )}
      <div className="mt-10 flex flex-col gap-9">{children}</div>
    </div>
  )
}

export function LegalSection({ n, title, children }: { n?: string; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold text-ink">
        {n ? `${n}. ` : ''}
        {title}
      </h2>
      <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-as-ink [&_a]:text-as-amber [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-ink [&_strong]:text-ink [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  )
}
