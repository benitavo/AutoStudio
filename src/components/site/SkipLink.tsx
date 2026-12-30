'use client'

import { useTr } from '@/i18n/tr'

/** The first link of a page, seen only by who comes with the keyboard: past the menu, to <main id="contenu">. */
export function SkipLink() {
  const tr = useTr()
  return <a href="#contenu" className="btn btn-dark sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:px-5 focus:py-2.5">{tr('Aller au contenu')}</a>
}
