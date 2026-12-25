import { type ReactNode } from 'react'
import { Input } from './input'
import { Labelled } from './labelled'
import { type Option, Select } from './select'

/** The row over a list that says which of it to show. */
export function Filters({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>
}

export function SearchFilter({ value, onChange }: { value: string; onChange: (text: string | undefined) => void }) {
  return <Labelled label="Search"><Input type="search" value={value} onChange={event => { onChange(event.target.value || undefined) }} /></Labelled>
}

/** `wide` for options that are sentences. */
export function FilterSelect({ label, value, options, onPick, wide = false }: { label: string; value: string; options: readonly Option[]; onPick: (value: string) => void; wide?: boolean }) {
  return <Labelled label={label}><Select value={value} options={options} onPick={onPick} className={wide ? 'w-72 max-w-full' : 'w-36'} /></Labelled>
}
