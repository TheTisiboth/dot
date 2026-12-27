import { type ReactNode } from 'react'
import { Input } from '@/components/ui/forms/input'
import { Labelled } from '@/components/ui/forms/labelled'
import { type Option, Select } from '@/components/ui/forms/select'

/** The options of a filter by one of the `labels`' keys, Any first. */
export const anyOf = (labels: Record<string, string>): Option[] => [['', 'Any'], ...Object.entries(labels)]

/** The row over a list that says which of it to show; two by two on a phone. */
export function Filters({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 items-end gap-3 *:min-w-0 *:has-[input]:col-span-full sm:flex sm:flex-wrap">{children}</div>
}

export function SearchFilter({ value, onChange }: { value: string; onChange: (text: string | undefined) => void }) {
  return <Labelled label="Search"><Input type="search" value={value} onChange={event => { onChange(event.target.value || undefined) }} /></Labelled>
}

/** `wide` for options that are sentences. */
export function FilterSelect({ label, value, options, onPick, wide = false }: { label: string; value: string; options: readonly Option[]; onPick: (value: string) => void; wide?: boolean }) {
  return <Labelled label={label}><Select value={value} options={options} onPick={onPick} className={wide ? 'sm:w-72' : 'sm:w-36'} /></Labelled>
}
