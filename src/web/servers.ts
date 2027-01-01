import { PROXY } from './hosts.js'
import { t } from './i18n.js'

/** A server that refused a request, or did not answer it. */
export class ServerError extends Error {
  constructor(
    readonly url: string,
    /** Null where no answer came, or none the browser lets a page read. */
    readonly status: number | null,
    /** What it said instead of sending the data. */
    readonly said = '',
  ) {
    super(`${status ?? 'no answer'} for ${url}${said && `: ${said}`}`)
  }
}

/** `fetch`, with every failure naming the server. */
export async function ask(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init).catch((e: unknown) => {
    throw init?.signal?.aborted ? e : new ServerError(url, null)
  })
  if (!res.ok) throw new ServerError(url, res.status)
  return res
}

const survey = (en: string, de: string) => () => t(`State survey of ${en}`, `Landesvermessung ${de}`)

/** By what their addresses contain. Those the proxy passes on are named by their part of its path. */
const SERVERS: [RegExp, () => string][] = [
  [/\/sn\//, survey('Saxony', 'Sachsen')],
  [/\/st\//, survey('Saxony-Anhalt', 'Sachsen-Anhalt')],
  [/\/he\//, survey('Hesse', 'Hessen')],
  [/\/bw\//, survey('Baden-Württemberg', 'Baden-Württemberg')],
  [/\/by\//, survey('Bavaria', 'Bayern')],
  [/\/hh\//, survey('Hamburg', 'Hamburg')],
  [/\/sl\//, survey('Saarland', 'Saarland')],
  [/\/hb\//, survey('Bremen', 'Bremen')],
  [/\/th\//, survey('Thuringia', 'Thüringen')],
  [/\/chm\//, () => t('Canopy map by Meta and WRI', 'Baumkarte von Meta und WRI')],
  [/geobasis-bb\.de/, survey('Brandenburg', 'Brandenburg')],
  [/nrw\.de/, survey('North Rhine-Westphalia', 'Nordrhein-Westfalen')],
  [/geodaten-mv\.de/, survey('Mecklenburg-Vorpommern', 'Mecklenburg-Vorpommern')],
  [/niedersachsen\.de/, survey('Lower Saxony', 'Niedersachsen')],
  [/rlp\.de/, survey('Rhineland-Palatinate', 'Rheinland-Pfalz')],
  [/mapterhorn\.com/, () => t('Terrain server Mapterhorn', 'Geländeserver Mapterhorn')],
]

const ours = () => t('Server of this project', 'Server dieses Projekts')

/** What went wrong, for somebody who wants to know whether to wait, retry or give up. */
export function readable(e: unknown): string {
  if (!(e instanceof ServerError)) return e instanceof Error && e.name === 'Error' ? e.message : String(e)
  const { url, status, said } = e
  if (status === null) {
    if (navigator.onLine === false) return t('You are offline.', 'Du bist offline.')
    // Past its daily limit Cloudflare answers for the proxy, in a way no page can read.
    if (url.startsWith(PROXY)) {
      return `${ours()}: ${t(
        'no answer. It may have reached its daily limit, which ends at midnight UTC.',
        'keine Antwort. Vielleicht ist sein Tageslimit erreicht, das endet um Mitternacht UTC.',
      )}`
    }
  }
  const name = SERVERS.find(([at]) => at.test(url))?.[1]() ?? (url.startsWith(PROXY) ? ours() : new URL(url, location.href).host)
  if (status === null) return `${name}: ${t('the server does not answer.', 'Der Server antwortet nicht.')}`
  if (said) return `${name}: ${t('the server says', 'Der Server sagt')} “${said}”`
  return `${name}: ${t(`the server answers with error ${status}.`, `Der Server antwortet mit Fehler ${status}.`)}`
}
