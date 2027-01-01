import type { AreaProperties, ProtectedArea } from '../shared/protectedAreas.js'
import { t } from './i18n.js'

function sourcesOf({ id, properties: { name, wikipedia, website } }: ProtectedArea): [label: string, url: string][] {
  const sources: [string, string][] = []
  if (website) sources.push([new URL(website).hostname.replace(/^www\./, ''), website])
  if (wikipedia) {
    const colon = wikipedia.indexOf(':')
    const article = encodeURIComponent(wikipedia.slice(colon + 1)).replace('%23', '#')
    sources.push(['Wikipedia', `https://${wikipedia.slice(0, colon)}.wikipedia.org/wiki/${article}`])
  }
  sources.push(['OpenStreetMap', `https://www.openstreetmap.org/${id < 0 ? 'relation' : 'way'}/${Math.abs(id)}`])
  if (name) {
    const query = encodeURIComponent(`"${name}" Schutzverordnung`)
    sources.push([t('search for its rules', 'Schutzverordnung suchen'), `https://duckduckgo.com/?q=${query}`])
  }
  return sources
}

const nameOf = ({ title, name }: AreaProperties) =>
  name.toLowerCase().includes(title.toLowerCase()) ? name : `${title} ${name}`

/** Protected areas by name, each with where to read about it. */
export function AreaList({ areas }: { areas: ProtectedArea[] }) {
  return (
    <>
      <ul>
        {areas.map((area) => (
          <li key={area.id}>
            {nameOf(area.properties)}
            <div className="sources">
              {sourcesOf(area).map(([label, url]) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {t(
        'The area’s own regulation says what is allowed. Often you have to stay on the paths. Exemptions come from the nature conservation authority.',
        'Was erlaubt ist, steht in der Schutzverordnung. Oft darf man die Wege nicht verlassen. Ausnahmen erteilt die Naturschutzbehörde.',
      )}
    </>
  )
}
