import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STATES } from './coverage.js'
import { integration } from './integration.js'
import { ORTHO_SURVEYS, SHADE_SURVEYS, statesCovered } from './surveys.js'

const byCode = (code: string) => integration().find((f) => f.code === code)!

describe('integration', () => {
  it('describes all sixteen states and nothing else', () => {
    const all = integration()
    expect(all).toHaveLength(16)
    expect(all.map((f) => f.code)).not.toContain('DE')
  })

  /**
   * The trap this whole file exists to avoid. A state name is written out in three places -- the
   * elevation sources, the basemap layers and the outlines -- and one spelt differently in any of
   * them does not fail: `nearState` waves an unknown name through and `statesCovered` quietly
   * matches nothing, so the map goes on claiming the old thing with no error anywhere.
   */
  it('uses no state name that has no outline', () => {
    const known = new Set(STATES.map((s) => s.name))
    for (const name of [...statesCovered(ORTHO_SURVEYS), ...statesCovered(SHADE_SURVEYS)]) {
      expect(known, `${name} is not a state in states.json`).toContain(name)
    }
  })

  it('reads canopy off the source that actually answers there', () => {
    const estimated = integration().filter((f) => f.canopy === 'estimated')
    expect(estimated.map((f) => f.code).sort()).toEqual(['SH', 'TH'])
  })

  /** Berlin is a hole in Brandenburg's outline, and the same survey holds both. */
  it('does not leave Berlin without a surface model', () => {
    expect(byCode('BE').canopy).toBe('measured')
  })

  it('takes buildings from a city model only in the states it covers', () => {
    expect(byCode('BB').buildings).toBe('survey')
    expect(byCode('BE').buildings).toBe('osm')
  })
})

/**
 * What the map's borders are filtered by.
 *
 * MapView splits boundaries.json into a solid layer and a dashed one by matching the feature's name
 * against the states a survey measures canopy in. Both lists come from the BKG, so they agree --
 * but the match is a string compare, and one of them spelt differently would not fail anywhere: it
 * would quietly draw every border in the country as the weaker promise.
 */
const BORDERS = new URL('public/boundaries.json', import.meta.url).pathname

describe('boundaries.json', () => {
  const drawn = (
    JSON.parse(readFileSync(BORDERS, 'utf8')) as {
      features: { properties: { name: string } }[]
    }
  ).features.map((f) => f.properties.name)

  it('draws every state and calls each what the outlines call it', () => {
    const known = STATES.filter((s) => s.code !== 'DE').map((s) => s.name)
    expect(drawn.sort()).toEqual([...known].sort())
  })

  it('has a border to draw solid for every state whose canopy is measured', () => {
    for (const f of integration().filter((f) => f.canopy === 'measured')) expect(drawn).toContain(f.name)
  })
})

