import { createFormHook, createFormHookContexts } from '@tanstack/react-form'
import { X } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { Button } from '@/components/ui/button'
import { INPUT, Labelled } from '@/components/ui/labelled'
import { type MonthDay, YearlyDatePicker } from '@/components/ui/yearlyDatePicker'
import { WEEKDAYS } from '@/format'

// The form fields of the panel, bound to TanStack Form: each reads and writes its field, and shows its errors

const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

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
    <Labelled label={label}>
      <span className="flex items-center gap-2">
        <input type="number" name={field.name} value={Number.isNaN(field.state.value) ? '' : field.state.value} onChange={event => { field.handleChange(event.target.valueAsNumber) }} onBlur={field.handleBlur} className={`${INPUT} w-20`} />
        {unit}
      </span>
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

/** Text, on several lines when `multiline`, or of the input `type`; blank means none when `optional`. */
function TextField({ label, hint, placeholder, optional = false, multiline = false, type = 'text' }: { label: string; hint?: string; placeholder?: string; optional?: boolean; multiline?: boolean; type?: 'text' | 'date' | 'time' | 'url' }) {
  const field = useFieldContext<string | null | undefined>()
  const control = {
    name: field.name,
    value: field.state.value ?? '',
    onChange: ({ target: { value } }: { target: { value: string } }) => { field.handleChange(optional && value === '' ? undefined : value) },
    onBlur: field.handleBlur,
    placeholder
  }
  return (
    <Labelled label={optional ? `${label} (optional)` : label}>
      {multiline
        ? <textarea {...control} rows={3} className="rounded-md border border-border bg-card p-2 text-base sm:text-sm" />
        : <input {...control} type={type} className={INPUT} />}
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

function SelectField({ label, options }: { label: string; options: readonly string[] }) {
  const field = useFieldContext<string>()
  return (
    <Labelled label={label}>
      <select name={field.name} value={field.state.value} onChange={event => { field.handleChange(event.target.value) }} onBlur={field.handleBlur} className={INPUT}>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </Labelled>
  )
}

/** One of the `labels`' keys, a radio each: none is picked at first, and one must be. */
function RadioField({ legend, labels }: { legend: string; labels: Record<string, string> }) {
  const field = useFieldContext<string | null | undefined>()
  return (
    <fieldset className="flex flex-col gap-1">
      <legend>{legend}</legend>
      {Object.entries(labels).map(([value, text]) => (
        <label key={value} className="flex items-center gap-2">
          <input type="radio" name={field.name} value={value} required checked={field.state.value === value} onChange={() => { field.handleChange(value) }} onBlur={field.handleBlur} />
          {text}
        </label>
      ))}
      <Errors />
    </fieldset>
  )
}

/** One of the `labels`' keys, or none while it is not known. */
function OptionalSelectField({ label, labels }: { label: string; labels: Record<string, string> }) {
  const field = useFieldContext<string | null | undefined>()
  return (
    <Labelled label={label}>
      <select name={field.name} value={field.state.value ?? ''} onChange={({ target: { value } }) => { field.handleChange(value === '' ? undefined : value) }} onBlur={field.handleBlur} className={INPUT}>
        <option value="">Not known yet</option>
        {Object.entries(labels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Labelled>
  )
}

/** Some of the `members`, the field holding their ids: the picked ones, each with its Remove, then a select to add one. */
function MembersField({ label, members }: { label: string; members: ReadonlyArray<{ id: number; name: string }> }) {
  const field = useFieldContext<number[]>()
  const ids = field.state.value
  const picked = members.filter(({ id }) => ids.includes(id))
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1">{label}</legend>
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {picked.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1">
              {name}
              <Button variant="ghost" size="icon" className="size-6 rounded-full" aria-label={`Remove ${name}`} onClick={() => { field.handleChange(ids.filter(other => other !== id)) }}><X aria-hidden className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <select name={field.name} aria-label="Add someone" value="" onChange={event => { field.handleChange([...ids, Number(event.target.value)]) }} onBlur={field.handleBlur} className={INPUT}>
        <option value="">{picked.length > 0 ? 'Add someone else' : 'Pick someone'}</option>
        {members.filter(({ id }) => !ids.includes(id)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      <Hint>Not in the list? They need to log in to the panel once.</Hint>
      <Errors />
    </fieldset>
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
    <Labelled label={label}>
      <input
        type="time"
        name={field.name}
        value={`${pad(hour)}:${pad(minute)}`}
        onChange={event => { if (event.target.value) field.handleChange({ hour: Number(event.target.value.slice(0, 2)), minute: Number(event.target.value.slice(3, 5)) }) }}
        onBlur={field.handleBlur}
        className={INPUT}
      />
    </Labelled>
  )
}

function YearlyDateField({ label, hint }: { label: string; hint?: string }) {
  const field = useFieldContext<MonthDay>()
  const labelId = useId()
  return (
    <div className="flex flex-col gap-1 text-sm">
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
    <Labelled label={label}>
      <select name={field.name} value={field.state.value} onChange={event => { field.handleChange(Number(event.target.value)) }} onBlur={field.handleBlur} className={INPUT}>
        {WEEKDAYS.map((name, day) => <option key={name} value={day}>{name}</option>)}
      </select>
    </Labelled>
  )
}

/** The form element around the fields. */
function Form({ className, children }: { className: string; children: ReactNode }) {
  const form = useFormContext()
  return (
    <form
      className={className}
      onSubmit={event => {
        event.preventDefault()
        // Refused by the server: the mutation's error, shown by the page, says why
        form.handleSubmit().catch(() => undefined)
      }}
    >
      {children}
    </form>
  )
}

/** Off while a field is invalid, or the form is being sent. */
function SubmitButton({ children }: { children: string }) {
  const form = useFormContext()
  return (
    <form.Subscribe selector={state => [state.canSubmit, state.isSubmitting] as const}>
      {([canSubmit, isSubmitting]) => <Button type="submit" disabled={!canSubmit || isSubmitting}>{children}</Button>}
    </form.Subscribe>
  )
}

/** A form saved as a whole: its fields, then Save and what came of it. */
function SavedForm({ saved, refused, children }: { saved: boolean; refused: string | undefined; children: ReactNode }) {
  return (
    <Form className="flex flex-col gap-4">
      {children}
      <div className="flex items-center gap-3">
        <SubmitButton>Save</SubmitButton>
        {saved && <p role="status" className="text-sm">Saved, good human! The bot uses it from now on.</p>}
      </div>
      {refused !== undefined && <p role="alert" className="text-sm text-red-700">{refused}</p>}
    </Form>
  )
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Errors, NumberField, TextField, SelectField, RadioField, OptionalSelectField, MembersField, ChoicesField, CheckboxField, TimeField, YearlyDateField, WeekdayField },
  formComponents: { Form, SubmitButton, SavedForm }
})
