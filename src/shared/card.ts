import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { CARD_TEXT, TEXT_HEIGHT } from './cardText.js'

/**
 * The picture a messenger shows for a shared line: a street map with the line on it, and below it
 * the line's length and the name of the app.
 *
 * Cloudflare's free plan stops a request after 10 ms of computing. So the map is asked for with a
 * palette, one byte per pixel, and everything else is written into those bytes.
 */

export const CARD = { width: 600, height: 315 }

type Point = [x: number, y: number]

const SMALLEST_M = 1200

/** The ground the card shows, in grid metres: the line in the middle, with its surroundings. */
export function cardView([ae, an]: Point, [be, bn]: Point) {
  const metres = Math.max(SMALLEST_M, 2 * Math.abs(be - ae), (2 * Math.abs(bn - an) * CARD.width) / CARD.height)
  const scale = CARD.width / metres
  const west = (ae + be) / 2 - metres / 2
  const north = (an + bn) / 2 + CARD.height / scale / 2
  return {
    bbox: [west, north - CARD.height / scale, west + metres, north],
    pixelOf: ([e, n]: Point): Point => [(e - west) * scale, (north - n) * scale],
  }
}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(data.length + 12)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'latin1')
  out.set(data, 8)
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8)
  return out
}

function chunksOf(png: Buffer): Map<string, Buffer[]> {
  const chunks = new Map<string, Buffer[]>()
  for (let at = SIGNATURE.length; at < png.length; ) {
    const length = png.readUInt32BE(at)
    const type = png.toString('latin1', at + 4, at + 8)
    chunks.set(type, [...(chunks.get(type) ?? []), png.subarray(at + 8, at + 8 + length)])
    at += length + 12
  }
  return chunks
}

const RED = [220, 38, 38]
/** From paper to full ink, for lettering with smooth edges. */
const INKS = [[255, 255, 255], [180, 182, 186], [104, 108, 117], [28, 35, 49]]

const APP = 'Highline Finder'
const STRIP = 44
const MARGIN = 14

/** The card for a line from `a` to `b`, which are pixels of the map. Throws on a PNG that is not stored as basemap.de's are. */
export function drawCard(map: Uint8Array, a: Point, b: Point, metres: number): Buffer {
  const chunks = chunksOf(Buffer.from(map))
  const header = chunks.get('IHDR')![0]!
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)]
  const [depth, colour, , , interlaced] = header.subarray(8)
  if (depth !== 8 || colour !== 3 || interlaced) throw new Error(`not a plain palette PNG: ${depth} bit, type ${colour}`)

  const rows = inflateSync(Buffer.concat(chunks.get('IDAT')!))
  const stride = width + 1
  for (let y = 0; y < height; y++) if (rows[y * stride]) throw new Error('a PNG with filtered rows')

  // The colours the map can best do without. A sample says which, in a fraction of the time.
  const used = new Uint32Array(256)
  for (let i = 1; i < rows.length; i += 7) used[rows[i]!]!++
  const [red, ...inks] = [...used.keys()].sort((p, q) => used[p]! - used[q]!).slice(0, 1 + INKS.length) as [number, ...number[]]
  const white = inks[0]!
  const palette = Buffer.alloc(768)
  palette.set(chunks.get('PLTE')![0]!)
  palette.set(RED, red * 3)
  INKS.forEach((ink, i) => palette.set(ink, inks[i]! * 3))

  const dot = ([cx, cy]: Point, radius: number, index: number) => {
    for (let y = Math.max(0, Math.ceil(cy - radius)); y <= Math.min(height - 1, cy + radius); y++) {
      const half = Math.sqrt(radius * radius - (y - cy) * (y - cy))
      const row = y * stride + 1
      rows.fill(index, row + Math.max(0, Math.ceil(cx - half)), row + Math.min(width, Math.floor(cx + half) + 1))
    }
  }
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))
  const stroke = (radius: number, atAnchors: number, index: number) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / (steps || 1)
      dot([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], radius, index)
    }
    dot(a, atAnchors, index)
    dot(b, atAnchors, index)
  }
  stroke(4, 7.5, white)
  stroke(2, 5, red)

  const top = height - STRIP
  rows.fill(white, top * stride)
  for (let y = top; y < height; y++) rows[y * stride] = 0
  const write = (text: string, left: number): number => {
    const { width: wide, ink } = CARD_TEXT[text]!
    const packed = Buffer.from(ink, 'base64')
    const start = (top + (STRIP - TEXT_HEIGHT) / 2) * stride + 1 + left
    for (let i = 0; i < wide * TEXT_HEIGHT; i++) {
      rows[start + Math.floor(i / wide) * stride + (i % wide)] = inks[(packed[i >> 2]! >> (2 * (i & 3))) & 3]!
    }
    return left + wide
  }
  let pen = MARGIN
  for (const digit of String(metres)) pen = write(digit, pen) + 2
  write('m', pen + 7)
  write(APP, width - MARGIN - CARD_TEXT[APP]!.width)

  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('PLTE', palette),
    chunk('IDAT', deflateSync(rows, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
