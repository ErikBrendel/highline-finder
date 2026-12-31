import { useSyncExternalStore } from 'react'
import { report } from './report.js'

export type Lang = 'en' | 'de'

const KEY = 'highline-finder.lang'

/** The language picked in the guide, or else the first of the browser's languages there is a text for. */
function detect(): Lang {
  // The tests run without a page, and must not depend on the language of the machine.
  if (typeof document === 'undefined') return 'en'
  try {
    const picked = localStorage.getItem(KEY)
    if (picked === 'en' || picked === 'de') return picked
  } catch (e) {
    report('reading the picked language', e)
  }
  const known = navigator.languages.map((l) => l.slice(0, 2).toLowerCase()).find((l) => l === 'en' || l === 'de')
  return (known as Lang | undefined) ?? 'en'
}

let current = detect()
const listeners = new Set<() => void>()

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang)
  } catch (e) {
    report('remembering the picked language', e)
  }
  current = lang
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** The language on screen. Only needed where a render is not enough: the root has everything render again on a switch. */
export const useLang = (): Lang => useSyncExternalStore(subscribe, () => current)

/**
 * Both texts side by side where they are used, so that neither is changed without seeing the other.
 *
 * Called while rendering, never while a module loads: a text kept from then stays in its language.
 */
export const t = <T>(en: T, de: T): T => (current === 'de' ? de : en)

/** A number that is read, not parsed: German has a decimal comma. */
export const decimal = (v: number | string): string => t(String(v), String(v).replace('.', ','))

export const fixed = (v: number, digits: number): string => decimal(v.toFixed(digits))

/** A whole number with its thousands separated. */
export const grouped = (v: number): string => v.toLocaleString(current)
