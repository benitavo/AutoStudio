'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectOption { value: string; label: string; lang?: string }
export interface SelectGroup { label?: string; options: SelectOption[] }

/** The most the open list takes, in px, and what a phone's fixed bars hide at the foot of the screen. */
const LIST_HEIGHT = 320
const PHONE_BARS = 150
/** Letters typed within this delay make one word. */
const TYPING_MS = 700

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * A choice in a list, in the site's own colours: a native list opens in the system's blue and grey.
 * The focus stays on the button; arrows, Home, End, a few letters, Enter and Escape do the rest.
 */
export function Select({ id, label, value, onChange, groups, placeholder, disabled, className }: {
  id?: string
  /** Its accessible name: what is written above it. */
  label: string
  value: string
  onChange: (value: string) => void
  groups: SelectGroup[]
  /** Shown while nothing listed is chosen. */
  placeholder?: string
  disabled?: boolean
  className?: string
}) {
  const own = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState({ up: false, height: LIST_HEIGHT })
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const typed = useRef({ word: '', at: 0 })
  const all = groups.flatMap(g => g.options)
  const chosen = all.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    const onPress = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', onPress)
    return () => document.removeEventListener('pointerdown', onPress)
  }, [open])
  // Only the list scrolls to its active line, never the page.
  useEffect(() => {
    const box = list.current
    const line = open ? box?.querySelector<HTMLElement>(`[data-i="${active}"]`) : null
    if (!box || !line) return
    if (line.offsetTop < box.scrollTop) box.scrollTop = line.offsetTop - 34
    else if (line.offsetTop + line.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = line.offsetTop + line.offsetHeight - box.clientHeight + 6
  }, [open, active])

  const show = () => {
    const box = button.current!.getBoundingClientRect()
    const below = window.innerHeight - box.bottom - (window.innerWidth < 1024 ? PHONE_BARS : 16)
    const above = box.top - 16
    const up = below < Math.min(LIST_HEIGHT, all.length * 44) && above > below
    setPlace({ up, height: Math.max(140, Math.min(LIST_HEIGHT, up ? above : below)) })
    setActive(Math.max(0, all.findIndex(o => o.value === value)))
    setOpen(true)
  }
  const choose = (o: SelectOption | undefined) => {
    setOpen(false)
    if (o && o.value !== value) onChange(o.value)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const letter = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key !== ' ' || (open && Date.now() - typed.current.at < TYPING_MS))
    if (!open && !letter) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() }
      return
    }
    if (letter) {
      e.preventDefault()
      if (!open) show()
      const now = Date.now()
      const word = plain(now - typed.current.at < TYPING_MS ? typed.current.word + e.key : e.key)
      typed.current = { word, at: now }
      const found = all.findIndex(o => plain(o.label).startsWith(word))
      if (found >= 0) setActive(found)
      return
    }
    if (e.key === 'Tab') { setOpen(false); return }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); return }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(all[active]); return }
    const next = { ArrowDown: active + 1, ArrowUp: active - 1, PageDown: active + 7, PageUp: active - 7, Home: 0, End: all.length - 1 }[e.key]
    if (next !== undefined) { e.preventDefault(); setActive(Math.min(all.length - 1, Math.max(0, next))) }
  }

  let i = -1
  return (
    <div ref={root} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }} className={cn('relative', className)}>
      <button
        ref={button} id={id} type="button" role="combobox" disabled={disabled} data-value={value}
        aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${own}-list`} aria-activedescendant={open ? `${own}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown}
        className={cn('flex h-11 w-full items-center justify-between gap-2 rounded-xl border bg-as-cream px-3 text-left text-base font-normal text-as-ink transition-colors hover:border-accent-300 focus-visible:border-accent-400 focus-visible:outline-none disabled:opacity-50 disabled:hover:border-as-line sm:text-sm', open ? 'border-accent-400 bg-white' : 'border-as-line')}
      >
        <span className={cn('truncate', !chosen?.value && 'text-as-muted')}>{chosen?.label ?? placeholder ?? ''}</span>
        <ChevronDown aria-hidden className={cn('h-4 w-4 shrink-0 text-as-amber transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open && (
        // Inside a <label>, a press on the list must not press the button again.
        <div
          ref={list} id={`${own}-list`} role="listbox" aria-label={label} onClick={e => e.preventDefault()} onMouseDown={e => e.preventDefault()}
          style={{ maxHeight: place.height }}
          className={cn('absolute left-0 z-40 w-max min-w-full max-w-[min(20rem,calc(100vw-3rem))] overflow-y-auto overscroll-contain rounded-xl border border-as-line bg-white p-1.5 text-as-ink shadow-[0_16px_40px_rgba(21,23,26,0.16)] animate-in fade-in-0 duration-150', place.up ? 'bottom-full mb-1.5' : 'top-full mt-1.5')}
        >
          {groups.map((g, n) => (
            <div key={n} role={g.label ? 'group' : 'presentation'} aria-label={g.label}>
              {g.label && <p aria-hidden className="px-3 pb-1 pt-2.5 text-xs font-semibold text-as-muted">{g.label}</p>}
              {g.options.map(o => {
                i++
                const line = i
                const current = o.value === value
                return (
                  <div
                    key={o.value} id={`${own}-${line}`} data-i={line} role="option" aria-selected={current} lang={o.lang}
                    onClick={() => choose(o)} onMouseMove={() => { if (active !== line) setActive(line) }}
                    className={cn('flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-[0.9375rem] sm:min-h-10 sm:text-sm', line === active && 'bg-as-cream', current ? 'font-semibold' : 'font-medium', !o.value && 'text-as-muted')}
                  >
                    {o.label}
                    {current && <Check aria-hidden className="h-4 w-4 shrink-0 text-as-amber" strokeWidth={2.5} />}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
