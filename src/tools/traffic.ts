import { execFileSync } from 'node:child_process'

/**
 * Today's requests to the site and the proxy, which share Cloudflare's free 100,000 a day.
 *
 *   npm run traffic
 *
 * Totals only, as the guide promises visitors that their requests are not logged. Uses wrangler's
 * login (`npx wrangler login`), because wrangler has no command for these numbers itself.
 */

const ACCOUNT = '053ba900a5229724c70287fff3635098'
const DAILY_LIMIT = 100_000

const QUERY = `query ($account: string, $since: Time) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      outcomes: workersInvocationsAdaptive(limit: 1000, filter: { datetime_geq: $since }, orderBy: [sum_requests_DESC]) {
        dimensions { scriptName status }
        sum { requests }
        quantiles { cpuTimeP50 cpuTimeP99 }
      }
      hours: workersInvocationsAdaptive(limit: 1000, filter: { datetime_geq: $since }, orderBy: [datetimeHour_ASC]) {
        dimensions { datetimeHour }
        sum { requests }
      }
    }
  }
}`

interface Reply {
  data: {
    viewer: {
      accounts: {
        outcomes: {
          dimensions: { scriptName: string; status: string }
          sum: { requests: number }
          quantiles: { cpuTimeP50: number; cpuTimeP99: number }
        }[]
        hours: { dimensions: { datetimeHour: string }; sum: { requests: number } }[]
      }[]
    }
  } | null
  errors: { message: string }[] | null
}

const login = execFileSync('npx', ['-y', 'wrangler@4', 'auth', 'token', '--json'], { encoding: 'utf8' })
const { token } = JSON.parse(login.slice(login.indexOf('{'))) as { token: string }

// The limit starts over at midnight UTC.
const since = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`
const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: QUERY, variables: { account: ACCOUNT, since } }),
})
const { data, errors } = (await res.json()) as Reply
if (!data || errors?.length) throw new Error(`Cloudflare: HTTP ${res.status}, ${errors?.map((e) => e.message).join('; ')}`)

const { outcomes, hours } = data.viewer.accounts[0]!
const total = outcomes.reduce((sum, o) => sum + o.sum.requests, 0)
console.log(`${total} of ${DAILY_LIMIT} requests since ${since}`)
console.table(
  outcomes.map(({ dimensions, sum, quantiles }) => ({
    worker: dimensions.scriptName,
    outcome: dimensions.status,
    requests: sum.requests,
    'CPU median ms': quantiles.cpuTimeP50 / 1000,
    'CPU 99 % ms': quantiles.cpuTimeP99 / 1000,
  })),
)
console.table(
  hours.map(({ dimensions, sum }) => ({
    hour: new Date(dimensions.datetimeHour).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
    requests: sum.requests,
  })),
)
