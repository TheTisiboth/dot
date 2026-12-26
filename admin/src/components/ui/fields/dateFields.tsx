import { twoDigits } from '@/lib/format'
import { DatePicker } from '../datePicker'
import { Labelled } from '../labelled'
import { TimePicker } from '../timePicker'
import { type MonthDay, YearlyDatePicker } from '../yearlyDatePicker'
import { useFieldContext } from './context'
import { FieldFrame, type FieldTexts } from './fieldFrame'

type TimeOfDay = { hour: number; minute: number }

/** A day, YYYY-MM-DD; none when `optional`, shown as its `fallback`; `from`: no day before that one. */
export function DateField({ from, fallback, ...texts }: FieldTexts & { from?: string; fallback?: string }) {
  const field = useFieldContext<string | undefined | null>()
  return (
    <FieldFrame {...texts}>
      <DatePicker value={field.state.value ?? ''} onPick={day => { field.handleChange(texts.optional && day === '' ? undefined : day) }} clearable={texts.optional} from={from} fallback={fallback} invalid={!field.state.meta.isValid} />
    </FieldFrame>
  )
}

/** A time, HH:MM. */
export function TimeField(texts: FieldTexts) {
  const field = useFieldContext<string>()
  return <FieldFrame {...texts}><TimePicker value={field.state.value} onPick={field.handleChange} invalid={!field.state.meta.isValid} /></FieldFrame>
}

/** A time as the settings keep it: its hour and its minute. */
export function TimeOfDayField({ label }: { label: string }) {
  const field = useFieldContext<TimeOfDay>()
  const { hour, minute } = field.state.value
  return (
    <Labelled label={label}>
      <TimePicker value={`${twoDigits(hour)}:${twoDigits(minute)}`} onPick={time => { field.handleChange({ hour: Number(time.slice(0, 2)), minute: Number(time.slice(3, 5)) }) }} />
    </Labelled>
  )
}

export function YearlyDateField(texts: FieldTexts) {
  const field = useFieldContext<MonthDay>()
  return <FieldFrame {...texts}><YearlyDatePicker value={field.state.value} onPick={field.handleChange} /></FieldFrame>
}
