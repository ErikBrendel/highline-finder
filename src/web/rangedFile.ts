import { ServerError, ask } from './servers.js'

interface Piece {
  offset: number
  length: number
}

/** Where a GeoTIFF keeps its index, which is read in many small pieces. */
const HEAD_BYTES = 65_536
const GATHER_MS = 30
/** Pieces nearer to each other than this are read as one. */
const GAP_BYTES = 16_384
/** The servers send about a megabyte a second per request, so a few at once are faster than one. */
const REQUEST_BYTES = 3e6

/** The fewest stretches of a file that hold all of these pieces, in as many requests as their size asks for. */
export function requestsFor(pieces: Piece[]): Piece[][] {
  const stretches: Piece[] = []
  for (const { offset, length } of [...pieces].sort((a, b) => a.offset - b.offset)) {
    const last = stretches.at(-1)
    if (last && offset <= last.offset + last.length + GAP_BYTES) {
      last.length = Math.max(last.length, offset + length - last.offset)
    } else stretches.push({ offset, length })
  }
  const requests: Piece[][] = []
  let bytes = Infinity
  for (const stretch of stretches) {
    if (bytes + stretch.length > REQUEST_BYTES) {
      requests.push([])
      bytes = 0
    }
    requests.at(-1)!.push(stretch)
    bytes += stretch.length
  }
  return requests
}

interface Part {
  offset: number
  data: ArrayBuffer
}

const RANGE = /^content-range: *bytes (\d+)-(\d+)/im

/** The parts of a reply to several ranges, each with headers of its own in front. */
export function partsOf(reply: ArrayBuffer): Part[] {
  const parts: Part[] = []
  for (let at = 0; at < reply.byteLength; ) {
    const text = new TextDecoder('latin1').decode(new Uint8Array(reply, at, Math.min(1024, reply.byteLength - at)))
    const [head, from, to] = RANGE.exec(text) ?? []
    if (!head) break
    const start = at + text.indexOf('\r\n\r\n', text.indexOf(head)) + 4
    at = start + Number(to) - Number(from) + 1
    parts.push({ offset: Number(from), data: reply.slice(start, at) })
  }
  return parts
}

/**
 * A file on a server, read in pieces, as the GeoTIFF library asks for them. Those wanted at about the
 * same time share a request, because each one counts towards the proxy's daily limit.
 */
export class RangedFile {
  readonly fileSize = null
  private head: Promise<Part[]> | null = null
  /** Some servers answer a request for several ranges with the whole file. */
  private oneRangeEach = false
  private next: { pieces: Piece[]; parts: Promise<Part[]> } | null = null

  constructor(private readonly url: string) {}

  fetch(pieces: Piece[]): Promise<ArrayBuffer[]> {
    return Promise.all(pieces.map((piece) => this.read(piece)))
  }

  private async read({ offset, length }: Piece): Promise<ArrayBuffer> {
    const parts = await (offset + length <= HEAD_BYTES
      ? (this.head ??= this.request([{ offset: 0, length: HEAD_BYTES }]))
      : this.gathered({ offset, length }))
    // A server may send pieces joined or in another order than asked for.
    const part = parts.find((p) => offset >= p.offset && offset < p.offset + p.data.byteLength)
    if (!part) throw new Error(`bytes ${offset}-${offset + length - 1} missing from the reply for ${this.url}`)
    return part.data.slice(offset - part.offset, offset - part.offset + length)
  }

  private gathered(piece: Piece): Promise<Part[]> {
    if (!this.next) {
      const pieces: Piece[] = []
      const parts = new Promise((resolve) => setTimeout(resolve, GATHER_MS)).then(async () => {
        this.next = null
        return (await Promise.all(requestsFor(pieces).map((stretches) => this.request(stretches)))).flat()
      })
      this.next = { pieces, parts }
    }
    this.next.pieces.push(piece)
    return this.next.parts
  }

  private async request(stretches: Piece[]): Promise<Part[]> {
    if (this.oneRangeEach && stretches.length > 1) {
      return (await Promise.all(stretches.map((stretch) => this.request([stretch])))).flat()
    }
    const ranges = stretches.map(({ offset, length }) => `${offset}-${offset + length - 1}`).join(',')
    const res = await ask(this.url, { headers: { Range: `bytes=${ranges}` } })
    if (res.status !== 206) {
      await res.body?.cancel()
      if (res.status === 200 && stretches.length > 1) {
        this.oneRangeEach = true
        return this.request(stretches)
      }
      throw new ServerError(this.url, res.status)
    }
    const reply = await res.arrayBuffer()
    if (/^multipart\//.test(res.headers.get('Content-Type') ?? '')) return partsOf(reply)
    return [{ offset: stretches[0]!.offset, data: reply }]
  }
}
