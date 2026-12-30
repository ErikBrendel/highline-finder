/**
 * Lays a drawing or photo of a site onto the ground, from points known in both.
 *
 * A homography: exact for a plan at any scale and rotation, and for a photo of flat ground from any
 * angle. What it cannot know is height: seen from a drone, whatever stands above the plane its pins
 * lie in is pushed outwards, by metres on a cliff edge. Those ends have to be moved afterwards.
 */

export type XY = [number, number]

export interface Pin {
  /** Pixel in the image, from its top left. */
  px: XY
  /** Metres east and north of the site's origin. */
  at: XY
}

/** A line drawn on the sheet whose length is documented. It holds the scale where pins are few. */
export interface KnownLength {
  a: XY
  b: XY
  metres: number
}

export type ToGround = (px: XY) => XY

/** How far off a pin and a documented length are taken to be, in metres. */
const PIN_ERROR = 3
const LENGTH_ERROR = 3

export const distance = (p: XY, q: XY) => Math.hypot(p[0] - q[0], p[1] - q[1])

/** Solves the symmetric system by Gauss-Jordan elimination. */
function solve(m: number[][], v: number[]): number[] {
  const rows = m.map((r, i) => [...r, v[i]!])
  for (let c = 0; c < rows.length; c++) {
    const pivot = rows.reduce((best, r, i) => (i >= c && Math.abs(r[c]!) > Math.abs(rows[best]![c]!) ? i : best), c)
    ;[rows[c], rows[pivot]] = [rows[pivot]!, rows[c]!]
    const lead = rows[c]!
    for (const r of rows) {
      if (r === lead) continue
      const f = r[c]! / lead[c]!
      for (let k = c; k < r.length; k++) r[k]! -= f * lead[k]!
    }
  }
  return rows.map((r, i) => r.at(-1)! / r[i]!)
}

/** Levenberg-Marquardt over numeric derivatives. Small enough for eight unknowns, and no more. */
function leastSquares(residuals: (x: number[]) => number[], start: number[]): number[] {
  const cost = (r: number[]) => r.reduce((s, v) => s + v * v, 0)
  let x = start
  let r = residuals(x)
  let damping = 1e-3
  for (let step = 0; step < 200 && damping < 1e12; step++) {
    const columns = x.map((v, i) => residuals(x.map((u, j) => (j === i ? v + 1e-6 : u))).map((q, k) => (q - r[k]!) / 1e-6))
    const normal = columns.map((c, i) =>
      columns.map((d, j) => c.reduce((s, q, k) => s + q * d[k]!, 0) * (i === j ? 1 + damping : 1) + (i === j ? 1e-12 : 0)),
    )
    const delta = solve(normal, columns.map((c) => -c.reduce((s, q, k) => s + q * r[k]!, 0)))
    const next = x.map((v, i) => v + delta[i]!)
    const nextR = residuals(next)
    if (cost(nextR) >= cost(r)) {
      damping *= 10
      continue
    }
    const done = cost(r) - cost(nextR) < 1e-12
    x = next
    r = nextR
    damping /= 10
    if (done) break
  }
  return x
}

/** Three pins give scale, rotation and shear; the perspective needs a fourth, or known lengths. */
export function fitSheet(pins: Pin[], lengths: KnownLength[]): ToGround {
  if (pins.length < 3) throw new Error('a sheet needs at least 3 pins')
  const mean = (i: 0 | 1) => pins.reduce((s, p) => s + p.px[i], 0) / pins.length
  const [cx, cy] = [mean(0), mean(1)]
  const size = Math.max(...pins.map((p) => distance(p.px, [cx, cy])))
  const reach = Math.max(...pins.map((p) => Math.hypot(...p.at)), 1)

  const project = (h: number[], [px, py]: XY): XY => {
    const x = (px - cx) / size
    const y = (py - cy) / size
    const w = h[6]! * x + h[7]! * y + 1
    return [((h[0]! * x + h[1]! * y + h[2]!) / w) * reach, ((h[3]! * x + h[4]! * y + h[5]!) / w) * reach]
  }
  const pinned = (h: number[]) =>
    pins.flatMap(({ px, at }) => {
      const p = project(h, px)
      return [(p[0] - at[0]) / PIN_ERROR, (p[1] - at[1]) / PIN_ERROR]
    })
  const measured = (h: number[]) =>
    lengths.map((l) => (distance(project(h, l.a), project(h, l.b)) - l.metres) / LENGTH_ERROR)

  const flat = leastSquares((h) => pinned([...h, 0, 0]), [0, 0, 0, 0, 0, 0])
  const start = [...flat, 0, 0]
  const perspective = pins.length * 2 + lengths.length >= 8
  const h = perspective ? leastSquares((x) => [...pinned(x), ...measured(x)], start) : start
  return (px) => project(h, px)
}
