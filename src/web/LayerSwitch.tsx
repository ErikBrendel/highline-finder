import type { HTMLAttributes, ReactNode } from 'react'

const Eye = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
    {!open && <path d="M4 20 20 4" />}
  </svg>
)

/** One thing the map shows, and whether it does. `children` sit beside the switch, in the same row. */
export function Layer({ name, note, on, onToggle, children, ...rest }: {
  name: string
  note: ReactNode
  on: boolean
  onToggle: (on: boolean) => void
  children?: ReactNode
} & Omit<HTMLAttributes<HTMLButtonElement>, 'onToggle'>) {
  return (
    <div className="layer">
      <button className="eye" role="switch" aria-checked={on} onClick={() => onToggle(!on)} title={`${on ? 'Hide' : 'Show'} ${name.toLowerCase()}`} {...rest}>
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

/** What a shut filter panel is hiding, each removable without opening it. */
export const FilterChips = ({ active }: { active: ActiveFilter[] }) => (
  <div className="chips">
    {active.map(({ label, clear }) => (
      <button key={label} onClick={clear} title="Remove this filter">{label} &times;</button>
    ))}
  </div>
)
