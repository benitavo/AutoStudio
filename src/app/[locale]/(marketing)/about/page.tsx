import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { SITE_URL } from '@/lib/site-config'
import { PageIntro } from '@/components/site/PageIntro'
import { Band, SectionHeading, Check } from '@/components/site/Section'
import { CtaBand } from '@/components/site/CtaBand'

const TITLE = 'À propos'
const DESCRIPTION =
  "Pourquoi VirtuAuto existe : de bonnes voitures perdent des clics à cause de photos prises sur un parking. Notre parti pris : changer le décor, jamais la voiture."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: { title: `${TITLE} | VirtuAuto`, description: DESCRIPTION, url: `${SITE_URL}/about`, type: 'website' },
}

const PRINCIPLES = [
  {
    title: 'La voiture reste la vôtre',
    body: "Seul le décor change. L'IA a pour consigne de garder la carrosserie, la peinture, les jantes, les vitres et la plaque, et le cadrage de votre photo est conservé.",
  },
  {
    title: 'Des prix affichés',
    body: "Les tarifs sont publics, sans engagement, et un rendu qui échoue est recrédité automatiquement. Vous savez ce que coûte chaque photo avant de commencer.",
  },
  {
    title: 'Vos photos restent les vôtres',
    body: "Elles servent uniquement à produire vos rendus. VirtuAuto ne revendique aucun droit sur elles et ne les utilise jamais pour entraîner une IA.",
  },
]

export default function AboutPage() {
  return (
    <>
      <PageIntro
        title="Chaque voiture mérite une photo de showroom."
        lead="VirtuAuto part d'un constat simple : des voitures en bon état perdent des clics parce que leurs photos sont prises sur un parking, entre deux autres véhicules, sous un ciel gris. La voiture est la bonne ; la photo ne la montre pas."
      />

      <Band tone="atelier" labelledBy="principes-title">
        <SectionHeading
          id="principes-title"
          title="Notre parti pris"
          lead="Donner à un garage indépendant les photos d'une concession, sans studio, sans logiciel de retouche et sans déplacer la voiture."
        />
        <ul className="mt-10 grid gap-5 md:grid-cols-3">
          {PRINCIPLES.map(p => (
            <li key={p.title} className="rounded-card border border-as-line bg-white p-6">
              <h3 className="flex gap-2.5 text-lg font-bold text-ink"><Check />{p.title}</h3>
              <p className="mt-2 leading-relaxed text-as-muted">{p.body}</p>
            </li>
          ))}
        </ul>
      </Band>

      <Band labelledBy="equipe-title">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <SectionHeading id="equipe-title" title="Une petite équipe, joignable." />
          <div className="flex flex-col gap-5 text-lg leading-relaxed text-as-muted">
            <p>
              VirtuAuto est édité par une petite équipe qui répond elle-même aux messages. Une question, un rendu qui ne vous
              convient pas, une idée pour l&apos;outil : écrivez-nous, c&apos;est ainsi que le produit avance.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/contact" className="btn btn-primary">Nous écrire</Link>
              <Link href="/pricing" className="btn btn-secondary">Voir les tarifs</Link>
            </div>
          </div>
        </div>
      </Band>

      <CtaBand body="Essayez sur vos propres voitures : les premiers rendus sont offerts, sans carte bancaire." location="about_final" />
    </>
  )
}
