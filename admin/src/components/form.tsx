import { createFormHook, createFormHookContexts } from '@tanstack/react-form'
import { type ReactNode, useId } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { type MonthDay, YearlyDatePicker } from '@/components/ui/yearlyDatePicker'

// The form fields of the panel, bound to TanStack Form: each reads and writes its field, and shows its errors

const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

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

function Hint({ children }: { children: string | undefined }) {
  return children && <span className="text-muted-foreground">{children}</span>
}

/** A number, with the `unit` it counts right after it. */
function NumberField({ label, unit, hint }: { label: string; unit?: string; hint?: string }) {
  const field = useFieldContext<number>()
  return (
    <label className={LABEL}>
      {label}
      <span className="flex items-center gap-2">
        <input type="number" name={field.name} value={Number.isNaN(field.state.value) ? '' : field.state.value} onChange={event => { field.handleChange(event.target.valueAsNumber) }} onBlur={field.handleBlur} className={`${INPUT} w-20`} />
        {unit}
      </span>
      <Hint>{hint}</Hint>
      <Errors />
    </label>
  )
}

/** Text; blank means none when `optional`. */
function TextField({ label, optional = false }: { label: string; optional?: boolean }) {
  const field = useFieldContext<string | undefined>()
  return (
    <label className={LABEL}>
      {optional ? `${label} (optional)` : label}
      <input name={field.name} value={field.state.value ?? ''} onChange={event => { field.handleChange(optional && event.target.value === '' ? undefined : event.target.value) }} onBlur={field.handleBlur} className={INPUT} />
      <Errors />
    </label>
  )
}

/** Several lines of text; blank means none when `optional`. */
function TextAreaField({ label, optional = false }: { label: string; optional?: boolean }) {
  const field = useFieldContext<string | undefined>()
  return (
    <label className={LABEL}>
      {optional ? `${label} (optional)` : label}
      <textarea name={field.name} rows={3} value={field.state.value ?? ''} onChange={event => { field.handleChange(optional && event.target.value === '' ? undefined : event.target.value) }} onBlur={field.handleBlur} className="rounded-md border border-border p-2 text-sm" />
      <Errors />
    </label>
  )
}

function SelectField({ label, options }: { label: string; options: readonly string[] }) {
  const field = useFieldContext<string>()
  return (
    <label className={LABEL}>
      {label}
      <select name={field.name} value={field.state.value} onChange={event => { field.handleChange(event.target.value) }} onBlur={field.handleBlur} className={INPUT}>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
}

/** A checkbox per choice, the field holding the checked ones in `choices` order. */
function ChoicesField({ label, choices }: { label: string; choices: readonly string[] }) {
  const field = useFieldContext<string[]>()
  const toggle = (choice: string, checked: boolean) => { field.handleChange(choices.filter(other => other === choice ? checked : field.state.value.includes(other))) }
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend>{label}</legend>
      {choices.map(choice => (
        <label key={choice} className="flex items-center gap-2">
          <input type="checkbox" checked={field.state.value.includes(choice)} onChange={event => { toggle(choice, event.target.checked) }} />
          {choice}
        </label>
      ))}
      <Errors />
    </fieldset>
  )
}

function CheckboxField({ label, hint }: { label: string; hint?: string }) {
  const field = useFieldContext<boolean>()
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={field.name} checked={field.state.value} onChange={event => { field.handleChange(event.target.checked) }} onBlur={field.handleBlur} className="mt-1" />
      <span className="flex flex-col">
        {label}
        <Hint>{hint}</Hint>
      </span>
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

function YearlyDateField({ label, hint }: { label: string; hint?: string }) {
  const field = useFieldContext<MonthDay>()
  const labelId = useId()
  return (
    <div className={LABEL}>
      <span id={labelId}>{label}</span>
      <YearlyDatePicker labelledBy={labelId} value={field.state.value} onPick={field.handleChange} />
      <Hint>{hint}</Hint>
      <Errors />
    </div>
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

/** A form saved as a whole: its fields, then Save and what came of it; Save is off while a field is invalid. */
function SavedForm({ saved, refused, children }: { saved: boolean; refused: string | undefined; children: ReactNode }) {
  const form = useFormContext()
  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={event => {
        event.preventDefault()
        // Refused by the server: the mutation's error, shown below, says why
        form.handleSubmit().catch(() => undefined)
      }}
    >
      {children}
      <form.Subscribe selector={state => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <div className="flex items-center gap-3">
            <button type="submit" disabled={!canSubmit || isSubmitting} className={buttonVariants()}>Save</button>
            {saved && <p role="status" className="text-sm">Saved. The bot uses it from now on.</p>}
          </div>
        )}
      </form.Subscribe>
      {refused !== undefined && <p role="alert" className="text-sm text-red-700">{refused}</p>}
    </form>
  )
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Errors, NumberField, TextField, TextAreaField, SelectField, ChoicesField, CheckboxField, TimeField, YearlyDateField, WeekdayField },
  formComponents: { SavedForm }
})
