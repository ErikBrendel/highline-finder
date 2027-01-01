import { readFlag, writeFlag } from './remembered.js'

const KEY = 'highline-finder.dev'

/**
 * Whether the unfinished parts are shown: urban lines with their filter, and other countries.
 *
 * On by default on the dev server only. Fixed for the life of the page: switching it reloads.
 */
export const DEV_MODE = typeof window !== 'undefined' && readFlag(KEY, import.meta.env?.DEV)

export function setDevMode(on: boolean): void {
  writeFlag(KEY, on)
  location.reload()
}
