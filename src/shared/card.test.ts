import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { CARD, cardView, drawLine } from './card.js'

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(data.length)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

it('draws the line onto the map and leaves the rest of it alone', () => {
  const [width, height] = [40, 30]
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 3], 8)
  const map = Buffer.concat([
    Buffer.alloc(8),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from([1, 2, 3])),
    chunk('IDAT', deflateSync(Buffer.alloc((width + 1) * height))),
  ])

  const png = drawLine(map, [10, 15], [30, 15])
  const dataOf = (type: string) => {
    const at = png.indexOf(type, 0, 'latin1')
    return png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4))
  }
  const rows = inflateSync(dataOf('IDAT'))
  const colourAt = (x: number, y: number) => {
    const index = rows[y * (width + 1) + x + 1]!
    return [...dataOf('PLTE').subarray(index * 3, index * 3 + 3)]
  }
  expect(colourAt(20, 15)).toEqual([220, 38, 38])
  expect(colourAt(20, 18)).toEqual([255, 255, 255])
  expect(colourAt(20, 25)).toEqual([1, 2, 3])
})

it('keeps a steep line on the card, in the middle', () => {
  const { bbox, pixelOf } = cardView([1000, 5000], [1100, 6000])
  const [[ax, ay], [bx, by]] = [pixelOf([1000, 5000]), pixelOf([1100, 6000])]
  expect((ax + bx) / 2).toBeCloseTo(CARD.width / 2)
  expect((ay + by) / 2).toBeCloseTo(CARD.height / 2)
  expect(by).toBeGreaterThan(0)
  expect(ay).toBeLessThan(CARD.height)
  expect((bbox[2]! - bbox[0]!) / (bbox[3]! - bbox[1]!)).toBeCloseTo(CARD.width / CARD.height)
})
