'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { LOCALE_NAMES, routing, type Locale } from '@/i18n/routing-config'
import { VIDEO_FORMATS } from '@/lib/presentation-video/plan'
import { DESTINATIONS, LENGTHS, type MusicLevel } from '@/lib/presentation-video/signature'
import { BUSINESSES, VOICES } from '@/lib/presentation-video/voices'
import { cn } from '@/lib/utils'
import { Select } from '@/components/app/Select'
import { BackgroundPicker, type Background } from './Background'
import { GOALS, type Choices } from './choices'
import { MusicPicker } from './MusicPicker'
import { Switch } from './Switch'

/** What is said and shown of a chip chosen among a few. */
export const CHIP = (on: boolean) => cn('min-h-11 cursor-pointer rounded-xl border px-3 py-2.5 focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', on ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')
const LEVELS: { id: MusicLevel; label: string }[] = [{ id: 'douce', label: trKey('Douce') }, { id: 'normale', label: trKey('Normale') }, { id: 'forte', label: trKey('Forte') }]

export const TITLE = 'font-display text-xl font-bold'

interface Shared { choices: Choices; choose: (patch: Partial<Choices>) => void }

/** What for, and who is speaking. */
export function GoalSection({ choices, choose, videoEnabled }: Shared & { videoEnabled: boolean }) {
  const tr = useTr()
  return (
    <div>
      <h2 className={TITLE}>{tr('Quel est votre objectif ?')}</h2>
      <div role="radiogroup" aria-label={tr('Objectif')} className="mt-3 grid gap-2 sm:grid-cols-3">
        {GOALS.map(g => {
          const off = !!g.sets.video && !videoEnabled
          return (
            <label key={g.id} className={cn(CHIP(choices.goal === g.id), 'px-4 py-3.5', off && 'cursor-not-allowed opacity-50')}>
              <input type="radio" name="goal" checked={choices.goal === g.id} disabled={off} onChange={() => choose({ goal: g.id, ...g.sets })} className="sr-only" />
              <span className="block font-display text-base font-bold">{tr(g.label)}</span>
              <span className="mt-0.5 block text-sm leading-snug text-as-muted">{tr(g.about)}</span>
            </label>
          )
        })}
      </div>
      <p className="mt-5 text-sm font-semibold">{tr('Votre activité')}</p>
      <div role="radiogroup" aria-label={tr('Votre activité')} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {BUSINESSES.map(b => (
          <label key={b.id} className={cn(CHIP(choices.business === b.id), 'flex items-center justify-center text-center')}>
            <input type="radio" name="business" checked={choices.business === b.id} onChange={() => choose({ business: b.id })} className="sr-only" />
            <span className="text-sm font-semibold leading-tight">{tr(b.label)}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

/** What a switch opens, set back from it. */
const Under = ({ children }: { children: ReactNode }) => <div className="border-b border-as-line py-3 last:border-0">{children}</div>

/** The background of the photos, replaced or kept. */
export function BackgroundSection({ choices, choose, background, film, imageEnabled, imageCost, locked }: Shared & {
  background: Background
  film: boolean
  imageEnabled: boolean
  imageCost: number
  /** Photos are being prepared in the decor chosen: it stays until they are done. */
  locked: boolean
}) {
  const tr = useTr()
  const credits = (n: number) => tr('{0} crédit{1}', [n, n === 1 ? '' : 's'])
  const changing = choices.background && imageEnabled
  return (
    <div>
        <Switch on={changing} disabled={!imageEnabled || locked} onChange={on => choose({ background: on })} title={tr('Remplacer le fond')} price={tr('{0} par photo', [credits(imageCost)])}>{changing ? tr('Toutes les photos dans le même décor, chacune sous son angle. La voiture ne change pas.') : film && choices.whole ? tr('Vos photos gardent leur lieu.') : tr('Vos photos restent comme elles sont, gratuitement.')}</Switch>
        {changing && (
          <>
            <Under><BackgroundPicker background={background} disabled={locked} /></Under>
            <Switch on={choices.inside} disabled={locked} onChange={inside => choose({ inside })} title={tr('Aussi derrière les vitres')} price={tr('{0} par photo', [credits(imageCost)])}>{tr('Le décor se voit depuis l’habitacle. Sinon, les photos d’intérieur restent telles quelles, sans crédit.')}</Switch>
          </>
        )}
        {!changing && film && (
          <Switch on={choices.whole && imageEnabled} disabled={!imageEnabled || locked} onChange={whole => choose({ whole })} title={tr('Voiture entière à l’écran')} price={tr('{0} par photo', [credits(imageCost)])}>{tr('La photo est agrandie au format de la vidéo, au même endroit. Sinon, elle est recadrée et la caméra longe la voiture.')}</Switch>
        )}
    </div>
  )
}

/** Where the film goes, which settles its format. */
function Destinations({ choices, choose }: Shared) {
  const tr = useTr()
  return (
    <>
      <p className="text-sm font-semibold">{tr('Format de la vidéo')}</p>
      <div role="radiogroup" aria-label={tr('Destination')} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {DESTINATIONS.map(d => {
          const { width, height } = VIDEO_FORMATS[d.format]
          return (
            <label key={d.id} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-3 sm:gap-3 focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', choices.destination === d.id ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')}>
              <input type="radio" name="destination" checked={choices.destination === d.id} onChange={() => choose({ destination: d.id })} className="sr-only" />
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center"><span className={cn('rounded-[3px] border-2', choices.destination === d.id ? 'border-as-ink bg-as-action' : 'border-as-muted')} style={{ height: height >= width ? 32 : 18, width: height > width ? 18 : 32 }} /></span>
              <span className="min-w-0 hyphens-auto text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{tr(d.label)}</span>
            </label>
          )
        })}
      </div>
    </>
  )
}

/** The film, or none, and every part of it on or off with what each one adds to the price. */
export function VideoSection({ choices, choose, language, videoEnabled, textEnabled, coverEnabled, costs }: Shared & {
  language: Locale
  videoEnabled: boolean
  textEnabled: boolean
  coverEnabled: boolean
  costs: { video: number; text: number; cover: number }
}) {
  const tr = useTr()
  const credits = (n: number) => tr('{0} crédit{1}', [n, n === 1 ? '' : 's'])
  const film = choices.video && videoEnabled
  return (
    <div>
        <Switch on={film} disabled={!videoEnabled} onChange={video => choose({ video })} title={tr('Créer la vidéo')} price={credits(costs.video)}>{videoEnabled ? tr('Un film de votre voiture, monté à partir de ses photos.') : tr('La création de vidéos est momentanément indisponible.')}</Switch>
        {film && (
          <>
            <Under>
              <Destinations choices={choices} choose={choose} />
        <div className="mt-6 grid gap-5 sm:grid-cols-[13rem_1fr]">
          <label className="block text-sm font-semibold">{tr('Langue de la vidéo')}
            <Select label={tr('Langue de la vidéo')} value={language} onChange={l => choose({ language: l as Locale })} groups={[{ options: routing.locales.map(l => ({ value: l, label: LOCALE_NAMES[l], lang: l })) }]} className="mt-2" />
          </label>
          <div>
            <p className="text-sm font-semibold">{tr('Durée de la vidéo')}</p>
            <div role="radiogroup" aria-label={tr('Durée de la vidéo')} className="mt-2 grid grid-cols-5 gap-2 max-sm:grid-cols-3">
              {LENGTHS.map(l => (
                <label key={l} className={cn(CHIP(choices.length === l), 'flex items-center justify-center px-1 text-center')}>
                  <input type="radio" name="length" checked={choices.length === l} onChange={() => choose({ length: l })} className="sr-only" />
                  <span className="text-sm font-semibold tabular-nums">{l === 'auto' ? tr('Auto') : tr('{0} s', [l])}</span>
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-as-muted">{tr('Une vidéo longue demande plus d’images. En automatique : 20 à 35 secondes.')}</p>
          </div>
        </div>
            </Under>
            <Switch on={choices.voice && textEnabled} disabled={!textEnabled} onChange={voice => choose({ voice })} title={tr('Voix')} price={textEnabled ? tr('{0} avec les textes', [credits(costs.text)]) : undefined}>{tr('Elle présente la voiture, une phrase par image.')}</Switch>
            {choices.voice && textEnabled && (
              <Under>
                <div role="radiogroup" aria-label={tr('Choix de la voix')} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {VOICES.map(v => (
                    <label key={v.id} className={cn(CHIP(choices.voiceId === v.id), 'flex items-center')}>
                      <input type="radio" name="voice" checked={choices.voiceId === v.id} onChange={() => choose({ voiceId: v.id })} className="sr-only" />
                      <span className="min-w-0 hyphens-auto text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{tr(v.label)}</span>
                    </label>
                  ))}
                </div>
              </Under>
            )}
            <Switch on={choices.captions && textEnabled} disabled={!textEnabled} onChange={captions => choose({ captions })} title={tr('Textes à l’écran')} price={textEnabled && !choices.voice ? credits(costs.text) : undefined}>{choices.voice ? tr('Les phrases de la voix, affichées à côté de la voiture. Compris avec la voix.') : tr('Une phrase courte par image, à côté de la voiture, jamais dessus.')}</Switch>
            <Switch on={choices.music} onChange={music => choose({ music })} title={tr('Musique')} price={tr('Compris')}>{tr('Libre de droits, elle baisse d’elle-même sous la voix.')}</Switch>
            {choices.music && (
              <Under>
                <MusicPicker value={choices.musicId} onChange={musicId => choose({ musicId })} />
                <div role="radiogroup" aria-label={tr('Volume de la musique')} className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <span className="col-span-3 text-as-muted">{tr('Volume')}</span>
                  {LEVELS.map(l => (
                    <label key={l.id} className={cn(CHIP(choices.musicLevel === l.id), 'text-center')}>
                      <input type="radio" name="music-level" checked={choices.musicLevel === l.id} onChange={() => choose({ musicLevel: l.id })} className="sr-only" />
                      <span className="font-semibold">{tr(l.label)}</span>
                    </label>
                  ))}
                </div>
              </Under>
            )}
            <Switch on={choices.coverAi && coverEnabled} disabled={!coverEnabled} onChange={coverAi => choose({ coverAi })} title={tr('Couverture créée par IA')} price={credits(costs.cover)}>{choices.coverAi && coverEnabled ? tr('Votre voiture dans une lumière de cinéma, avec un titre. Vous la voyez avant de publier.') : tr('Sans elle, la couverture est une image de la vidéo avec un titre, comprise.')}</Switch>
          </>
        )}
    </div>
  )
}

/** The dealer's own mark on what is made. */
export function BrandSection({ choices, choose, background, logoUrl, changing, film, locked }: Shared & { background: Background; logoUrl: string | null; changing: boolean; film: boolean; locked: boolean }) {
  const tr = useTr()
  return (
    <div>
        <Switch on={choices.brand} onChange={brand => choose({ brand })} title={tr('Ma marque')} price={tr('Compris')}>{film ? tr('Votre logo sur la couverture et à la fin de la vidéo, avec votre téléphone.') : tr('Votre logo sur les photos.')}</Switch>
        {choices.brand && (logoUrl
          ? changing && (
            <>
              <Switch on={background.logo} disabled={locked} onChange={on => background.setLogo(on)} title={tr('Mon logo sur chaque photo')}>{background.place === 'wall' ? tr('Sur le mur, derrière la voiture.') : tr('Dans un coin de l’image.')}</Switch>
              {background.logo && (
                <Under>
                  <div role="radiogroup" aria-label={tr('Emplacement du logo')} className="grid grid-cols-2 gap-2">
                    {([['wall', tr('Sur le mur')], ['bottom-right', tr('Dans un coin')]] as const).map(([place, label]) => (
                      <label key={place} className={cn(CHIP((background.place === 'wall') === (place === 'wall')), 'text-center')}>
                        <input type="radio" name="logo-place" disabled={locked} checked={(background.place === 'wall') === (place === 'wall')} onChange={() => background.setLogo(true, place)} className="sr-only" />
                        <span className="text-sm font-semibold">{label}</span>
                      </label>
                    ))}
                  </div>
                </Under>
              )}
            </>
          )
          : <p className="border-t border-as-line py-3 text-sm text-as-muted">{tr('Vous n’avez pas encore ajouté de logo :')}{' '}<Link href="/app/brand-kit" className="font-semibold text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('ouvrir le kit de marque')}</Link>.</p>)}
    </div>
  )
}
