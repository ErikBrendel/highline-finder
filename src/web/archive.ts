import { inflateSync } from 'fflate'
import { ServerError, ask } from './servers.js'
import { readCached, writeCached } from './tileCache.js'

/**
 * One file out of a ZIP archive on a server, without downloading the archive.
 *
 * Some surveys publish a whole city or district as a single ZIP of a gigabyte. Its directory is at
 * the end and says where each file starts, so a file costs one range request once that is read.
 */

interface Member {
  offset: number
  packed: number
  size: number
}

const DIRECTORY_GUESS = 1 << 18
const END_RECORD = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
const LOCAL_HEADER = 30
/** Room for the name and the extra field in front of a file's data, whose lengths only it knows. */
const HEADER_SLACK = 1024

async function range(url: string, spec: string): Promise<Response> {
  const res = await ask(url, { headers: { Range: `bytes=${spec}` } })
  if (res.status !== 206) throw new ServerError(url, res.status)
  return res
}

/** The files in an archive's directory, by lower-case name without folders. */
function parseDirectory(directory: Uint8Array): Map<string, Member> {
  const view = new DataView(directory.buffer, directory.byteOffset, directory.byteLength)
  const members = new Map<string, Member>()
  let at = 0
  while (at + 46 <= directory.length && view.getUint32(at, true) === DIRECTORY_ENTRY) {
    const nameLength = view.getUint16(at + 28, true)
    const name = new TextDecoder().decode(directory.subarray(at + 46, at + 46 + nameLength))
    members.set(name.slice(name.lastIndexOf('/') + 1).toLowerCase(), {
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      offset: view.getUint32(at + 42, true),
    })
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return members
}

async function readDirectory(url: string): Promise<Map<string, Member>> {
  const key = `zip-directory:${url}`
  const kept = await readCached(key)
  if (kept) return parseDirectory(new Uint8Array(kept))

  const tail = new Uint8Array(await (await range(url, `-${DIRECTORY_GUESS}`)).arrayBuffer())
  const view = new DataView(tail.buffer)
  let end = tail.length - 22
  while (end >= 0 && view.getUint32(end, true) !== END_RECORD) end--
  if (end < 0) throw new Error(`no ZIP directory at the end of ${url}`)
  const size = view.getUint32(end + 12, true)
  const offset = view.getUint32(end + 16, true)
  const directory =
    size <= end
      ? tail.slice(end - size, end)
      : new Uint8Array(await (await range(url, `${offset}-${offset + size - 1}`)).arrayBuffer())
  writeCached(key, directory.buffer as ArrayBuffer)
  return parseDirectory(directory)
}

const directories = new Map<string, Promise<Map<string, Member>>>()

/** A file's contents by its lower-case name, or null where the archive has none by that name. */
export async function fromArchive(url: string, name: string): Promise<Uint8Array | null> {
  let directory = directories.get(url)
  if (!directory) {
    directory = readDirectory(url)
    directory.catch(() => directories.delete(url))
    directories.set(url, directory)
  }
  const member = (await directory).get(name)
  if (!member) return null

  const key = `${url}#${name}`
  let packed = await readCached(key)
  if (!packed) {
    const last = member.offset + LOCAL_HEADER + HEADER_SLACK + member.packed
    const bytes = await (await range(url, `${member.offset}-${last}`)).arrayBuffer()
    const view = new DataView(bytes)
    const start = LOCAL_HEADER + view.getUint16(26, true) + view.getUint16(28, true)
    packed = bytes.slice(start, start + member.packed)
    writeCached(key, packed)
  }
  return inflateSync(new Uint8Array(packed), { out: new Uint8Array(member.size) })
}
