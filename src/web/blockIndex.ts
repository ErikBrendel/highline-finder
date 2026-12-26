import { osmUrl } from './hosts.js'

/**
 * Which blocks a build produced, and under which version they are published.
 *
 * Without it a block that is missing because the deployment is broken and a block that is missing
 * because there is nothing in those kilometres are the same silence -- and the first of those
 * would quietly stop the planner asking for height over roads. With it, absent from the index means
 * empty and present-but-unfetchable means broken, which is worth saying out loud.
 *
 * Fetched past every cache, unlike the blocks: the index is what moves to a new build, and a block
 * URL carries its version, so a stored block can never be read under another build's index.
 */
interface Built {
  version: string
  blocks: Set<string>
}

/** The index of the blocks published under `folder`, asked for once a session. */
export function blockIndex(folder: '' | 'buildings/'): () => Promise<Built> {
  let index: Promise<Built> | null = null
  return () => {
    index ??= fetch(osmUrl(`${folder}index.json`), { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`${res.status} for the OSM block index ${folder}`)
        const parsed = (await res.json()) as { version: string; blocks: string[] }
        return { version: parsed.version, blocks: new Set(parsed.blocks) }
      })
      .catch((e: unknown) => {
        // Asked again by the next block, rather than every block failing for the rest of the session.
        index = null
        throw e
      })
    return index
  }
}
