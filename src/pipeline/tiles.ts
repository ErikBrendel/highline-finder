import { Grid } from '../shared/grid.js'

/**
 * Which 1 km tiles are worth loading, decided twice: from a coarse look at the terrain before the
 * terrain itself is loaded, and from the pairs found on it before the canopy is.
 */

/**
 * Greatest fall from each cell to any cell within `radius`, as a new grid.
 *
 * Mirrors the anchor scan's own gate -- `minDropDepth` within `dropSearchRadius` -- rather than
 * measuring relief. Relief over a large window does not discriminate: Tropical, Niederfinow and a
 * measured dead-flat rectangle all exceed 16 m of it. What separates them is how
 * steeply the ground falls, which is what this measures.
 *
 * Naive rather than separable, because a max-drop is not a separable operation and the grid is
 * small: 16 m cells over 137 km2 is half a million cells with a 2-cell reach.
 */
export function dropField(g: Grid, radius: number): Grid {
  const r = Math.max(1, Math.round(radius / g.res))
  const out = new Float32Array(g.w * g.h).fill(NaN)
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const v = g.data[y * g.w + x]!
      if (Number.isNaN(v)) continue
      let drop = 0
      for (let j = Math.max(0, y - r), je = Math.min(g.h - 1, y + r); j <= je; j++) {
        for (let i = Math.max(0, x - r), ie = Math.min(g.w - 1, x + r); i <= ie; i++) {
          const u = g.data[j * g.w + i]!
          if (!Number.isNaN(u) && v - u > drop) drop = v - u
        }
      }
      out[y * g.w + x] = drop
    }
  }
  return new Grid(out, g.w, g.h, g.e0, g.n1, g.res)
}

/**
 * The unit every fetching decision is taken in.
 *
 * A coarse pass at 16 m can conclude whatever it likes about a hillside and still only act a whole
 * tile at a time. The rule below counts on this lattice.
 */
export const TILE_M = 1000

const tileOf = (e: number, n: number) => `${Math.floor(e / TILE_M)}_${Math.floor(n / TILE_M)}`

/** The fixed denominator a tile's coverage is judged against. See tilesWorthLoading. */
export const cellsPerSourceTile = (res: number) => (TILE_M / res) ** 2

/**
 * The 1 km tiles worth fetching at full resolution, from a coarse drop field.
 *
 * Two rules, because a single passing cell means nothing. A tile qualifies only when `minCoverage`
 * of its cells fall far enough -- a flat kilometre with three cells scraping past a threshold is a
 * ditch, not terrain worth a search, and taking any single cell as evidence let exactly that pull
 * in whole tiles. A fraction rather than a count so the rule does not change meaning when the
 * coarse resolution does.
 *
 * The result is then everything within `reach` of a passing cell in a qualified tile, not every
 * neighbour of a qualified tile. A line runs up to `maxLength` from its anchor and unloaded terrain
 * reads as absent rather than as an error, so the margin has to exist -- but growing it from the
 * cells that earned it keeps it far tighter than growing it from whole tiles.
 */
export function tilesWorthLoading(
  drop: Grid,
  minDrop: number,
  minCoverage: number,
  reach: number,
): Set<string> {
  const passes = new Map<string, number>()
  const passing: [number, number][] = []

  for (let y = 0; y < drop.h; y++) {
    for (let x = 0; x < drop.w; x++) {
      const v = drop.data[y * drop.w + x]!
      // Negated rather than `v < minDrop`, so a hole in the data is skipped rather than counted.
      // Both NaN and an out-of-range read compare false against everything, and the wrong sense of
      // this test silently promoted every hole to a passing cell.
      if (!(v >= minDrop)) continue
      const e = drop.e0 + (x + 0.5) * drop.res
      const n = drop.n1 - (y + 0.5) * drop.res
      passes.set(tileOf(e, n), (passes.get(tileOf(e, n)) ?? 0) + 1)
      passing.push([e, n])
    }
  }

  /**
   * A whole tile's worth of cells, not the number this window happened to see.
   *
   * Counting only what is in the window makes a tile's verdict depend on the shape of whatever asks
   * about it, which is exactly what a chunked pipeline cannot have. It cost real ground: the
   * Gollenberg at Otto Lilienthal has 46 passing cells in its tile, 1.2 % of it, and was fetched for
   * years only because the area of interest drawn around it clipped that tile to a 1000 x 490 m
   * sliver sitting on the valley -- within which the fraction looked like 9 %. The first chunk to
   * see the whole tile rejected it and the 65 lines there vanished.
   *
   * A tile only partly inside the window is now judged on the cells that are, against the full
   * denominator, so it is rejected rather than flattered. That is the conservative direction and
   * only reaches tiles at the very edge of a window, which chunks load a halo beyond anyway.
   */
  const cellsPerTile = cellsPerSourceTile(drop.res)

  const out = new Set<string>()
  for (const [e, n] of passing) {
    if ((passes.get(tileOf(e, n)) ?? 0) < cellsPerTile * minCoverage) continue
    for (let te = Math.floor((e - reach) / 1000); te <= Math.floor((e + reach) / 1000); te++) {
      for (let tn = Math.floor((n - reach) / 1000); tn <= Math.floor((n + reach) / 1000); tn++) {
        out.add(`33${te}-${tn}`)
      }
    }
  }
  return out
}

/**
 * The 1 km tiles the corridors of these lines pass through, expanded by `margin`.
 *
 * Used to fetch the canopy for the ground a line actually crosses instead of for the whole
 * chunk. A span is at most `maxLength`, so its bounding box covers at most two tiles per
 * axis and enumerating that box is both exact enough and trivially conservative. The margin covers
 * the refinement pass, which moves an anchor by up to `refineRadius` after this set is fixed --
 * without it a refined line could sample a tile that was never loaded, and an unloaded surface cell
 * reads as bare ground rather than as an error.
 */
export function corridorTiles(
  segments: Iterable<[{ e: number; n: number }, { e: number; n: number }]>,
  margin: number,
): Set<string> {
  const out = new Set<string>()
  for (const [a, b] of segments) {
    const e0 = Math.floor((Math.min(a.e, b.e) - margin) / 1000)
    const e1 = Math.floor((Math.max(a.e, b.e) + margin) / 1000)
    const n0 = Math.floor((Math.min(a.n, b.n) - margin) / 1000)
    const n1 = Math.floor((Math.max(a.n, b.n) + margin) / 1000)
    for (let e = e0; e <= e1; e++) for (let n = n0; n <= n1; n++) out.add(`33${e}-${n}`)
  }
  return out
}
