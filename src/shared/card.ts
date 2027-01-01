import { crc32, deflateSync, inflateSync } from 'node:zlib'

/**
 * The picture a messenger shows for a shared line: a street map with the line on it.
 *
 * Cloudflare's free plan stops a request after 10 ms of computing. So the map is asked for with a
 * palette, one byte per pixel, and the line is written into those bytes.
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

const WHITE = [255, 255, 255]
const RED = [220, 38, 38]

/** The map with a line on it from `a` to `b`, which are pixels. Throws on a PNG that is not stored as basemap.de's are. */
export function drawLine(map: Uint8Array, a: Point, b: Point): Buffer {
  const chunks = chunksOf(Buffer.from(map))
  const header = chunks.get('IHDR')![0]!
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)]
  const [depth, colour, , , interlaced] = header.subarray(8)
  if (depth !== 8 || colour !== 3 || interlaced) throw new Error(`not a plain palette PNG: ${depth} bit, type ${colour}`)

  const rows = inflateSync(Buffer.concat(chunks.get('IDAT')!))
  const stride = width + 1
  for (let y = 0; y < height; y++) if (rows[y * stride]) throw new Error('a PNG with filtered rows')

  // The two colours the map can best do without. A sample says which, in a fraction of the time.
  const used = new Uint32Array(256)
  for (let i = 1; i < rows.length; i += 7) used[rows[i]!]!++
  const [white, red] = [...used.keys()].sort((p, q) => used[p]! - used[q]!) as [number, number]
  const palette = Buffer.alloc(768)
  palette.set(chunks.get('PLTE')![0]!)
  palette.set(WHITE, white * 3)
  palette.set(RED, red * 3)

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

  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('PLTE', palette),
    chunk('IDAT', deflateSync(rows, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
