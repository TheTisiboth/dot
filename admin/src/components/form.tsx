import { createFormHook, createFormHookContexts } from '@tanstack/react-form'

// The form fields of the panel, bound to TanStack Form: each reads and writes its field, and shows its errors

const { fieldContext, formContext, useFieldContext } = createFormHookContexts()

const INPUT = 'h-9 rounded-md border border-border px-2 text-sm'
const LABEL = 'flex flex-col gap-1 text-sm'
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

type TimeOfDay = { hour: number; minute: number }

const pad = (value: number) => String(value).padStart(2, '0')

/** The schema's messages for this field, from the form's validation. */
function Errors() {
  const { state: { meta } } = useFieldContext()
  const messages = meta.errors.map(error => (error as { message?: string } | undefined)?.message).filter(message => message !== undefined)
  return messages.length > 0 && <p role="alert" className="text-sm text-red-700">{messages.join(', ')}</p>
}

function NumberField({ label }: { label: string }) {
  const field = useFieldContext<number>()
  return (
    <label className={LABEL}>
      {label}
      <input type="number" name={field.name} value={Number.isNaN(field.state.value) ? '' : field.state.value} onChange={event => { field.handleChange(event.target.valueAsNumber) }} onBlur={field.handleBlur} className={INPUT} />
      <Errors />
    </label>
  )
}

/** Text; blank means none when `optional`. */
function TextField({ label, optional = false }: { label: string; optional?: boolean }) {
  const field = useFieldContext<string | undefined>()
  return (
    <label className={LABEL}>
      {label}
      <input name={field.name} value={field.state.value ?? ''} onChange={event => { field.handleChange(optional && event.target.value === '' ? undefined : event.target.value) }} onBlur={field.handleBlur} className={INPUT} />
      <Errors />
    </label>
  )
}

function CheckboxField({ label }: { label: string }) {
  const field = useFieldContext<boolean>()
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={field.name} checked={field.state.value} onChange={event => { field.handleChange(event.target.checked) }} onBlur={field.handleBlur} />
      {label}
    </label>
  )
}

function TimeField({ label }: { label: string }) {
  const field = useFieldContext<TimeOfDay>()
  const { hour, minute } = field.state.value
  return (
    <label className={LABEL}>
      {label}
      <input
        type="time"
        name={field.name}
        value={`${pad(hour)}:${pad(minute)}`}
        onChange={event => { if (event.target.value) field.handleChange({ hour: Number(event.target.value.slice(0, 2)), minute: Number(event.target.value.slice(3, 5)) }) }}
        onBlur={field.handleBlur}
        className={INPUT}
      />
    </label>
  )
}

function WeekdayField({ label }: { label: string }) {
  const field = useFieldContext<number>()
  return (
    <label className={LABEL}>
      {label}
      <select name={field.name} value={field.state.value} onChange={event => { field.handleChange(Number(event.target.value)) }} onBlur={field.handleBlur} className={INPUT}>
        {WEEKDAYS.map((name, day) => <option key={name} value={day}>{name}</option>)}
      </select>
    </label>
  )
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Errors, NumberField, TextField, CheckboxField, TimeField, WeekdayField },
  formComponents: {}
})
