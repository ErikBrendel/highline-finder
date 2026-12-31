import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { t } from './i18n.js'

const Eye = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
    {!open && <path d="M4 20 20 4" />}
  </svg>
)

/** One thing the map shows, and whether it does. `children` sit beside the switch, chips below it. */
export function Layer({ name, note, on, onToggle, children, ...rest }: {
  name: string
  note: ReactNode
  on: boolean
  onToggle: (on: boolean) => void
  children?: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onToggle'>) {
  return (
    <div className="layer">
      <button className="eye" role="switch" aria-checked={on} onClick={() => onToggle(!on)} title={t(`${on ? 'Hide' : 'Show'} ${name.toLowerCase()}`, `${name} ${on ? 'ausblenden' : 'einblenden'}`)} {...rest}>
        <Eye open={on} />
        <b>{name}</b>
        <span>{note}</span>
      </button>
      {children}
    </div>
  )
}

export interface ActiveFilter {
  label: string
  clear: () => void
}

/** The filters in use, each removable without looking for its slider. */
export const FilterChips = ({ active }: { active: ActiveFilter[] }) => (
  <div className="chips">
    {active.map(({ label, clear }) => (
      <button key={label} onClick={clear} title={t('Remove this filter', 'Diesen Filter entfernen')}>{label} &times;</button>
    ))}
  </div>
)
