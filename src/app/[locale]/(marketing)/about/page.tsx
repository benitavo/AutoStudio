import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { trKey } from '@/i18n/tr-core'
import { editionMetadata, editionTr, type EditionParams } from '@/lib/edition-page.server'
import { PageIntro } from '@/components/site/PageIntro'
import { Band, SectionHeading, Check } from '@/components/site/Section'
import { CtaBand } from '@/components/site/CtaBand'

// In French, and in German for the German edition (GERMAN_PATHS).
const TITLE = trKey('À propos')
const DESCRIPTION = trKey(
  "Pourquoi VirtuAuto existe : de bonnes voitures perdent des clics à cause de photos prises sur un parking. Notre parti pris : changer le décor, jamais la voiture.")

export function generateMetadata({ params }: { params: EditionParams }): Promise<Metadata> {
  return editionMetadata(params, '/about', { title: TITLE, description: DESCRIPTION })
}

const PRINCIPLES = [
  {
    title: trKey('La voiture reste la vôtre'),
    body: trKey("Seul le décor change. L'IA a pour consigne de garder la carrosserie, la peinture, les jantes, les vitres et la plaque, et le cadrage de votre photo est conservé."),
  },
  {
    title: trKey('Des prix affichés'),
    body: trKey("Les tarifs sont publics, sans engagement, et un rendu qui échoue est recrédité automatiquement. Vous savez ce que coûte chaque photo avant de commencer."),
  },
  {
    title: trKey('Vos photos restent les vôtres'),
    body: trKey("Elles servent uniquement à produire vos rendus. VirtuAuto ne revendique aucun droit sur elles et ne les utilise jamais pour entraîner une IA."),
  },
]

export default async function AboutPage({ params }: { params: EditionParams }) {
  setRequestLocale((await params).locale)
  const tr = await editionTr(params)
  return (
    <>
      <PageIntro
        title={tr('Chaque voiture mérite une photo de showroom.')}
        lead={tr("VirtuAuto part d'un constat simple : des voitures en bon état perdent des clics parce que leurs photos sont prises sur un parking, entre deux autres véhicules, sous un ciel gris. La voiture est la bonne ; la photo ne la montre pas.")}
      />

      <Band tone="atelier" labelledBy="principes-title">
        <SectionHeading
          id="principes-title"
          title={tr('Notre parti pris')}
          lead={tr("Donner à un garage indépendant les photos d'une concession, sans studio, sans logiciel de retouche et sans déplacer la voiture.")}
        />
        <ul className="mt-10 grid gap-5 md:grid-cols-3">
          {PRINCIPLES.map(p => (
            <li key={p.title} className="rounded-card border border-as-line bg-white p-6">
              <h3 className="flex gap-2.5 text-lg font-bold text-ink"><Check />{tr(p.title)}</h3>
              <p className="mt-2 leading-relaxed text-as-muted">{tr(p.body)}</p>
            </li>
          ))}
        </ul>
      </Band>

      <Band labelledBy="equipe-title">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <SectionHeading id="equipe-title" title={tr('Une petite équipe, joignable.')} />
          <div className="flex flex-col gap-5 text-lg leading-relaxed text-as-muted">
            <p>
              {tr("VirtuAuto est édité par une petite équipe qui répond elle-même aux messages. Une question, un rendu qui ne vous convient pas, une idée pour l'outil : écrivez-nous, c'est ainsi que le produit avance.")}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/contact" className="btn btn-primary">{tr('Nous écrire')}</Link>
              <Link href="/pricing" className="btn btn-secondary">{tr('Voir les tarifs')}</Link>
            </div>
          </div>
        </div>
      </Band>

      <CtaBand body={tr('Essayez sur vos propres voitures : les premiers rendus sont offerts, sans carte bancaire.')} location="about_final" />
    </>
  )
}
