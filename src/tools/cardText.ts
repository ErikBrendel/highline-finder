import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

/**
 * The lettering of the preview card, drawn once into `src/shared/cardText.ts`, because the worker
 * that puts it on the card has no fonts. Needs Arimo installed.
 *
 *   npx tsx src/tools/cardText.ts
 */

const HEIGHT = 32
const BASELINE = 25

async function lettering(text: string, size: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${HEIGHT}"><rect width="400" height="${HEIGHT}" fill="#fff"/><text x="4" y="${BASELINE}" font-family="Arimo, Arimo for Powerline" font-weight="bold" font-size="${size}">${text}</text></svg>`
  const shades = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer()
  const inked = (x: number) => Array.from({ length: HEIGHT }, (_, y) => shades[y * 400 + x]!).some((v) => v < 210)
  const columns = Array.from({ length: 400 }, (_, x) => x).filter(inked)
  const [from, width] = [columns[0]!, columns.at(-1)! - columns[0]! + 1]
  const packed = Buffer.alloc(Math.ceil((width * HEIGHT) / 4))
  for (let i = 0; i < width * HEIGHT; i++) {
    const shade = shades[Math.floor(i / width) * 400 + from + (i % width)]!
    packed[i >> 2]! |= Math.round(((255 - shade) / 255) * 3) << (2 * (i & 3))
  }
  return { width, ink: packed.toString('base64') }
}

const drawn: Record<string, { width: number; ink: string }> = {}
for (const glyph of '0123456789m') drawn[glyph] = await lettering(glyph, 31)
drawn['Highline Finder'] = await lettering('Highline Finder', 25)

await writeFile(
  new URL('../shared/cardText.ts', import.meta.url),
  `// Written by src/tools/cardText.ts, from the font Arimo Bold (Apache License 2.0).

export const TEXT_HEIGHT = ${HEIGHT}

/** Two bits of ink per pixel, row by row. */
export const CARD_TEXT: Record<string, { width: number; ink: string }> = ${JSON.stringify(drawn, null, 2)}
`,
)
