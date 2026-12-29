import { describe, expect, it } from 'vitest'
import {
  BLEND_STOPS,
  MIX_MAX,
  basemapOpacity,
  basemapVisible,
  lineOpacity,
  lineWidth,
  scoreColor,
  stopAt,
} from './mapStyle.js'
import { SHADE_BASELINE, applyShading, makeOpaque, normaliseShade } from './shadeMath.js'

const n = BLEND_STOPS.length

it('colours a score between the two stops round it', () => {
  expect(['#64748b', '#f59e0b', '#22c55e']).toEqual([10, 50, 90].map(scoreColor))
  expect(scoreColor(55)).toBe('#ccc220')
})

describe('basemap cross-fade', () => {
  it('shows exactly one stop at each whole position', () => {
    for (let stop = 0; stop < n; stop++) {
      const shown = BLEND_STOPS.map((_, i) => i).filter((i) => basemapVisible(i, stop, n))
      expect(shown).toEqual([stop])
      expect(basemapOpacity(stop, stop)).toBe(1)
    }
  })

  it('blends the two adjacent stops in between', () => {
    const shown = BLEND_STOPS.map((_, i) => i).filter((i) => basemapVisible(i, 0.5, n))
    expect(shown).toEqual([0, 1])
    expect(basemapOpacity(1, 0.5)).toBeCloseTo(0.5)
    expect(basemapOpacity(0, 0.5)).toBe(1)
  })

  it('never lets the background show through', () => {
    for (let at = 0; at <= n - 1; at += 0.25) {
      const bottom = BLEND_STOPS.map((_, i) => i).filter((i) => basemapVisible(i, at, n)).shift()!
      expect(basemapOpacity(bottom, at)).toBe(1)
    }
  })

  it('hides layers a fully opaque layer already covers, so their tiles are not fetched', () => {
    // At the far end only OSM is drawn, even though the layers below it still exist.
    expect(basemapVisible(0, n - 1, n)).toBe(false)
    expect(basemapVisible(n - 2, n - 1, n)).toBe(false)
    expect(basemapVisible(n - 1, n - 1, n)).toBe(true)
  })
})

describe('stopAt', () => {
  it('keeps the three named maps on the whole numbers a shared link already uses', () => {
    // The reason the slider still runs 0-2: map=1 in a link written before the shaded composites
    // existed has to still mean pure hillshade.
    expect(BLEND_STOPS[stopAt(0)]!.id).toBe('ortho')
    expect(BLEND_STOPS[stopAt(1)]!.id).toBe('hillshade')
    expect(BLEND_STOPS[stopAt(MIX_MAX)]!.id).toBe('osm')
  })

  it('puts a shaded composite under each halfway mark', () => {
    expect(BLEND_STOPS[stopAt(0.5)]!.id).toBe('orthoShaded')
    expect(BLEND_STOPS[stopAt(1.5)]!.id).toBe('osmShaded')
  })
})

describe('applyShading', () => {
  /** One pixel of each, as the canvas hands them over: RGBA, eight bits a channel. */
  const px = (r: number, g: number, b: number) => Uint8ClampedArray.from([r, g, b, 255])

  it('leaves a pixel untouched where the terrain is flat', () => {
    const base = px(120, 60, 30)
    applyShading(base, px(SHADE_BASELINE, SHADE_BASELINE, SHADE_BASELINE))
    expect([...base]).toEqual([120, 60, 30, 255])
  })

  it('scales all three channels together, so the colour keeps its hue', () => {
    const base = px(120, 60, 30)
    applyShading(base, px(98, 98, 98))
    // Half the baseline, so half of everything -- the 2:1 ratio between the channels survives.
    expect([...base].slice(0, 3)).toEqual([60, 30, 15])
  })

  it('brightens above the baseline and clamps rather than wrapping', () => {
    const base = px(200, 100, 50)
    applyShading(base, px(255, 255, 255))
    expect(base[1]).toBeGreaterThan(100)
    expect(base[0]).toBe(255)
  })

  it('leaves alpha alone, so the layer below still shows where the map is transparent', () => {
    const base = Uint8ClampedArray.from([120, 60, 30, 40])
    applyShading(base, px(255, 255, 255))
    expect(base[3]).toBe(40)
  })
})

describe('line emphasis', () => {
  /** Reads a width expression at one zoom. */
  const at = (expr: unknown, zoom: number): number => {
    // ['interpolate', ['linear'], ['zoom'], z0, w0, z1, w1] or a bare width.
    if (!Array.isArray(expr)) return expr as number
    const [z0, w0, z1, w1] = expr.slice(3) as number[]
    const t = Math.min(1, Math.max(0, (zoom - z0!) / (z1! - z0!)))
    return w0! + (w1! - w0!) * t
  }

  it('draws every line wider when emphasised, at every zoom the map reaches', () => {
    for (const zoom of [6, 9, 12, 15, 18]) {
      expect(at(lineWidth(1), zoom)).toBeGreaterThan(at(lineWidth(0), zoom))
    }
  })

  it('helps most where a line is only a few pixels long', () => {
    // The whole point: at z15 a 400 m line already crosses the screen, at z9 it is a hairline.
    const boost = (zoom: number) => at(lineWidth(1), zoom) / at(lineWidth(0), zoom)
    expect(boost(9)).toBeGreaterThan(boost(15))
  })

  it('stops dimming the lines as they swell, and dims them again as they settle', () => {
    expect(lineOpacity(0)).toBeCloseTo(0.7)
    expect(lineOpacity(0.5)).toBeCloseTo(0.85)
    expect(lineOpacity(1)).toBeCloseTo(1)
  })

  it('grows smoothly rather than jumping, so a half-finished swell is half-way', () => {
    const width = (e: number) => at(lineWidth(e), 9)
    expect(width(0.5)).toBeGreaterThan(width(0))
    expect(width(0.5)).toBeLessThan(width(1))
  })
})

/**
 * Surveys disagree about what flat ground looks like: Brandenburg renders it at #c4c4c4, Saxony at
 * #dddddd. Stacked as they come, the border between them is a step in brightness across an unbroken
 * field -- and the multiply that shades a basemap divides by one fixed grey, so the paler survey
 * brightens everything it covers.
 */
describe('normaliseShade', () => {
  const pixel = (v: number) => {
    const data = new Uint8ClampedArray([v, v, v, 128])
    normaliseShade(data, 0xdd, SHADE_BASELINE)
    return data
  }

  it('puts one survey’s flat ground on the grey the other one is read against', () => {
    expect(pixel(0xdd)[0]).toBe(SHADE_BASELINE)
  })

  it('leaves black black and white white, so no contrast is lost at either end', () => {
    expect(pixel(0)[0]).toBe(0)
    expect(pixel(255)[0]).toBe(255)
  })

  it('keeps the order of everything in between', () => {
    const values = [0, 60, 120, 220, 0xdd, 255].map((v) => pixel(v)[0]!)
    expect([...values].sort((a, b) => a - b)).toEqual(values)
  })

  it('leaves alpha alone, which is what lets the next survey show through', () => {
    expect(pixel(200)[3]).toBe(128)
  })

  it('does nothing at all to a survey already on the common grey', () => {
    const data = new Uint8ClampedArray([10, 200, 250, 7])
    normaliseShade(data, SHADE_BASELINE, SHADE_BASELINE)
    expect([...data]).toEqual([10, 200, 250, 7])
  })

  /**
   * Agreeing about flat ground says nothing about how far from it a hillside is drawn. Saxony
   * renders about twice Brandenburg's relief for the same slope and Saxony-Anhalt about a third.
   */
  describe('contrast', () => {
    const at = (v: number, contrast: number) => {
      const data = new Uint8ClampedArray([v, v, v, 255])
      normaliseShade(data, SHADE_BASELINE, SHADE_BASELINE, contrast)
      return data[0]!
    }

    it('leaves flat ground exactly where it is, whatever the factor', () => {
      expect(at(SHADE_BASELINE, 0.52)).toBe(SHADE_BASELINE)
      expect(at(SHADE_BASELINE, 3.05)).toBe(SHADE_BASELINE)
    })

    it('scales how far a slope departs from flat, both ways', () => {
      expect(at(SHADE_BASELINE - 20, 0.5)).toBe(SHADE_BASELINE - 10)
      expect(at(SHADE_BASELINE + 20, 0.5)).toBe(SHADE_BASELINE + 10)
      expect(at(SHADE_BASELINE - 10, 3)).toBe(SHADE_BASELINE - 30)
    })

    it('clamps rather than wrapping where a lifted survey runs out of room', () => {
      expect(at(255, 3)).toBe(255)
      expect(at(0, 3)).toBe(0)
    })
  })
})

/**
 * Saxony-Anhalt renders its relief at 80 % alpha, so drawn as it arrives a fifth of the flat grey
 * beneath it mixes into every hillside and flattens the relief by that much.
 */
describe('makeOpaque', () => {
  it('takes a survey at its word where it has ground, and leaves the rest to the next one', () => {
    const data = new Uint8ClampedArray([90, 90, 90, 205, 40, 40, 40, 0])
    makeOpaque(data)
    expect([...data]).toEqual([90, 90, 90, 255, 40, 40, 40, 0])
  })
})
