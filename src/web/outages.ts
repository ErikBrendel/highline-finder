const FAILURES = 5
const PAUSE_MS = 2 * 60_000

/**
 * Which map servers are not worth asking right now: the ones whose last five answers were all
 * failures, for two minutes. A state's server can be down for days, and a pan asks for dozens of tiles.
 */
export class Outages {
  private readonly services = new Map<string, { failures: number; until: number }>()

  isOut(service: string): boolean {
    return Date.now() < (this.services.get(service)?.until ?? 0)
  }

  failed(service: string): void {
    const failures = (this.services.get(service)?.failures ?? 0) + 1
    this.services.set(service, { failures, until: failures < FAILURES ? 0 : Date.now() + PAUSE_MS })
  }

  answered(service: string): void {
    this.services.delete(service)
  }
}
