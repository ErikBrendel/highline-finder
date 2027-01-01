import { report } from './report.js'
import { loadLibrary, newId, parseLibrary, STORE_KEY, type ExportFile } from './spots.js'
import { loadVault, parseVault, SEALED_PREFIX, VAULT_KEY } from './vault.js'

/**
 * What was kept in the browser under the old address, erikbrendel.github.io, brought along by the
 * redirect there (see bridge/index.html). A browser keeps storage per address, so without this every
 * kept line would seem gone after the move.
 *
 * It arrives in the link's fragment, which no server sees, as the old storage entries by key.
 */

const OLD_ORIGIN = 'https://erikbrendel.github.io/'
const PREFIX = 'highline-finder.'
/** Which delivery was taken last. The old address sends the same one with every link opened there. */
const RECEIVED_KEY = `${PREFIX}received`

/** Tells deliveries apart without keeping a second copy of them, which may hold secret spots. */
function checksum(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return `${text.length}-${h}`
}

function asFile(entries: Record<string, string>): ExportFile {
  const { spots, draft } = parseLibrary(entries[STORE_KEY] ?? null)
  const vault = parseVault(JSON.parse(entries[VAULT_KEY] ?? 'null'))
  const sealed = spots.flatMap(({ id }) => (entries[SEALED_PREFIX + id] ? [{ id, data: entries[SEALED_PREFIX + id]! }] : []))
  const open = spots.filter((s) => s.lines.length)
  if (draft) open.push({ id: newId(), name: draft.name, lines: [draft], edited: Date.now(), secret: false })
  return { spots: open, sealed: vault && sealed.length ? { vault, spots: sealed } : null }
}

/**
 * Takes the delivery out of the address bar, and into storage when nothing is kept here yet. To be
 * called before anything reads the storage. What cannot go in without asking is returned, to be
 * imported like a file: there are lines here already, or the link did not come from the old address.
 */
export function receive(): ExportFile | null {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const kept = fragment.get('kept')
  if (!kept) return null
  fragment.delete('kept')
  const rest = fragment.toString()
  history.replaceState(null, '', `${location.pathname}${location.search}${rest && `#${rest}`}`)
  try {
    const mark = checksum(kept)
    if (localStorage.getItem(RECEIVED_KEY) === mark) return null
    const entries = Object.fromEntries(
      Object.entries(JSON.parse(kept) as Record<string, unknown>).filter(
        (e): e is [string, string] => e[0].startsWith(PREFIX) && typeof e[1] === 'string',
      ),
    )
    const here = loadLibrary()
    if (document.referrer.startsWith(OLD_ORIGIN) && !here.spots.length && !here.draft && !loadVault()) {
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
      localStorage.setItem(RECEIVED_KEY, mark)
      return null
    }
    const file = asFile(entries)
    // Secret spots may be skipped on import, so those are offered again with the next old link.
    if (!file.sealed && !file.spots.some((s) => s.secret)) localStorage.setItem(RECEIVED_KEY, mark)
    return file.sealed || file.spots.length ? file : null
  } catch (e) {
    report('taking over the lines kept under the old address', e)
    return null
  }
}
