import { WEEKDAYS } from '@/lib/format'
import { Labelled } from '../labelled'
import { Select } from '../select'
import { useFieldContext } from './context'

/** One of the `labels`' keys. */
export function SelectField({ label, labels }: { label: string; labels: Record<string, string> }) {
  const field = useFieldContext<string>()
  return (
    <Labelled label={label}>
      <Select value={field.state.value} options={Object.entries(labels)} onPick={field.handleChange} className="sm:w-48" />
    </Labelled>
  )
}

/** One of the `labels`' keys, or none while it is not known. */
export function OptionalSelectField({ label, labels }: { label: string; labels: Record<string, string> }) {
  const field = useFieldContext<string | null | undefined>()
  return (
    <Labelled label={label}>
      <Select value={field.state.value ?? ''} options={[['', 'Not known yet'], ...Object.entries(labels)]} onPick={value => { field.handleChange(value === '' ? undefined : value) }} />
    </Labelled>
  )
}

export function WeekdayField({ label }: { label: string }) {
  const field = useFieldContext<number>()
  return (
    <Labelled label={label}>
      <Select value={String(field.state.value)} options={WEEKDAYS.map((name, day) => [String(day), name])} onPick={day => { field.handleChange(Number(day)) }} className="sm:w-36" />
    </Labelled>
  )
}
