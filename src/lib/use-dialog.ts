'use client'

import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, video[controls], audio[controls], iframe, [contenteditable="true"], [tabindex]'

// The dialogs now open, the last one on top: a window opened over another one (email to verify over
// the marketing kit) gets the keys alone, and the page scrolls again only once all are closed.
const stack: HTMLElement[] = []
let pageOverflow = ''

const focusable = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.tabIndex >= 0 && el.getClientRects().length > 0)

/**
 * What every modal window owes the keyboard: the focus moves in, Tab stays inside, Escape closes, the
 * page behind does not scroll, and the focus returns where it was. `ref` is the role="dialog" element.
 * `open`: for a window that is part of a component always mounted.
 */
export function useDialog(ref: RefObject<HTMLElement | null>, onClose: () => void, open = true) {
  // Read at the key press, so a new onClose on each render does not move the focus again.
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    // An autoFocus field already took it: its opener is then unknown, and nothing is restored.
    const before = dialog.contains(document.activeElement) ? null : document.activeElement as HTMLElement | null
    if (!stack.length) {
      pageOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    stack.push(dialog)
    if (before || !dialog.contains(document.activeElement)) {
      // The window itself, so that a screen reader says its title; the next Tab is its first control.
      if (!dialog.hasAttribute('tabindex')) dialog.tabIndex = -1
      dialog.style.outline = 'none'
      dialog.focus({ preventScroll: true })
    }

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== dialog || e.defaultPrevented) return
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); close.current(); return }
      if (e.key !== 'Tab') return
      const all = focusable(dialog)
      const at = document.activeElement
      const first = all[0]
      const last = all[all.length - 1]
      if (!first) { e.preventDefault(); return }
      if (!dialog.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
      else if (e.shiftKey && (at === first || at === dialog)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(dialog), 1)
      if (!stack.length) document.body.style.overflow = pageOverflow
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [ref, open])
}
