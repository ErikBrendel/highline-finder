import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Outages } from './outages.js'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const failing = (outages: Outages, times: number) => {
  for (let i = 0; i < times; i++) outages.failed('down')
}

it('leaves a server alone for two minutes after five failures in a row, then tries it once more', () => {
  const outages = new Outages()
  failing(outages, 4)
  expect(outages.isOut('down')).toBe(false)
  failing(outages, 1)
  expect(outages.isOut('down')).toBe(true)
  expect(outages.isOut('up')).toBe(false)
  vi.advanceTimersByTime(2 * 60_000)
  expect(outages.isOut('down')).toBe(false)
  failing(outages, 1)
  expect(outages.isOut('down')).toBe(true)
})

it('starts counting afresh once the server has answered', () => {
  const outages = new Outages()
  failing(outages, 4)
  outages.answered('down')
  failing(outages, 4)
  expect(outages.isOut('down')).toBe(false)
})
