import { createFormHook, createFormHookContexts } from '@tanstack/react-form'
import { X } from 'lucide-react'
import { type ReactNode } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox, Radio } from '@/components/ui/checkbox'
import { DatePicker, type MonthDay, YearlyDatePicker } from '@/components/ui/datePicker'
import { Input, Textarea } from '@/components/ui/input'
import { Labelled } from '@/components/ui/labelled'
import { Select } from '@/components/ui/select'
import { TimePicker } from '@/components/ui/timePicker'
import { Switch } from '@/components/ui/switch'
import { WEEKDAYS, twoDigits } from '@/lib/format'

// The form fields of the panel, bound to TanStack Form: each reads and writes its field, and shows its errors

const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

type TimeOfDay = { hour: number; minute: number }

/** The schema's messages for this field, from the form's validation. */
function Errors() {
  const { state: { meta } } = useFieldContext()
  const messages = meta.errors.map(error => (error as { message?: string } | undefined)?.message).filter(message => message !== undefined)
  return messages.length > 0 && <Alert>{messages.join(', ')}</Alert>
}

function Hint({ children }: { children: string | undefined }) {
  return children && <span className="text-muted-foreground">{children}</span>
}

/** A number, with the `unit` it counts right after it; whole unless `step` says otherwise; blank means none when `optional`. */
function NumberField({ label, unit, hint, step, optional = false }: { label: string; unit?: string; hint?: string; step?: number; optional?: boolean }) {
  const field = useFieldContext<number | null | undefined>()
  const value = field.state.value ?? NaN
  const change = (number: number) => { field.handleChange(optional && Number.isNaN(number) ? undefined : number) }
  return (
    <Labelled label={optional ? `${label} (optional)` : label}>
      <span className="flex items-center gap-2">
        <Input type="number" name={field.name} step={step} value={Number.isNaN(value) ? '' : value} onChange={event => { change(event.target.valueAsNumber) }} onBlur={field.handleBlur} aria-invalid={!field.state.meta.isValid} className="w-20" />
        {unit}
      </span>
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

/** Text, on several lines when `multiline`, a day or a time by `type`; blank means none when `optional`, which a day shows as its `fallback`; `from`: no day before that one. */
function TextField({ label, hint, placeholder, fallback, optional = false, multiline = false, rows, from, type = 'text' }: { label: string; hint?: string; placeholder?: string; fallback?: string; optional?: boolean; multiline?: boolean; rows?: number; from?: string; type?: 'text' | 'date' | 'time' | 'url' }) {
  const field = useFieldContext<string | null | undefined>()
  const value = field.state.value ?? ''
  const change = (text: string) => { field.handleChange(optional && text === '' ? undefined : text) }
  const invalid = !field.state.meta.isValid
  const control = { 'name': field.name, value, 'onChange': ({ target }: { target: { value: string } }) => { change(target.value) }, 'onBlur': field.handleBlur, placeholder, 'aria-invalid': invalid }
  return (
    <Labelled label={optional ? `${label} (optional)` : label}>
      {type === 'date' && <DatePicker value={value} onPick={change} clearable={optional} from={from} fallback={fallback} invalid={invalid} />}
      {type === 'time' && <TimePicker value={value} onPick={change} invalid={invalid} />}
      {(type === 'text' || type === 'url') && (multiline ? <Textarea {...control} rows={rows} /> : <Input {...control} type={type} />)}
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

/** One of the `labels`' keys. */
function SelectField({ label, labels }: { label: string; labels: Record<string, string> }) {
  const field = useFieldContext<string>()
  return (
    <Labelled label={label}>
      <Select value={field.state.value} options={Object.entries(labels)} onPick={field.handleChange} className="sm:w-48" />
    </Labelled>
  )
}

/** One of the `labels`' keys, a radio each: none is picked at first, and one must be. */
function RadioField({ legend, labels }: { legend: string; labels: Record<string, string> }) {
  const field = useFieldContext<string | null | undefined>()
  return (
    <fieldset className="flex flex-col gap-1.5 text-sm">
      <legend className="mb-1.5 font-medium">{legend}</legend>
      {Object.entries(labels).map(([value, text]) => (
        <label key={value} className="flex items-center gap-2">
          <Radio name={field.name} value={value} required checked={field.state.value === value} onChange={() => { field.handleChange(value) }} onBlur={field.handleBlur} />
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
      <Select value={field.state.value ?? ''} options={[['', 'Not known yet'], ...Object.entries(labels)]} onPick={value => { field.handleChange(value === '' ? undefined : value) }} />
    </Labelled>
  )
}

/** Some of the `members`, the field holding their ids: the picked ones, each with its Remove, then a select to add one. */
function MembersField({ label, members, hint }: { label: string; members: ReadonlyArray<{ id: number; name: string }>; hint: string }) {
  const field = useFieldContext<number[]>()
  const ids = field.state.value
  const picked = members.filter(({ id }) => ids.includes(id))
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1.5 font-medium">{label}</legend>
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {picked.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-1 rounded-control bg-muted py-1 pl-3 pr-1">
              {name}
              <Button variant="ghost" size="iconSm" aria-label={`Remove ${name}`} onClick={() => { field.handleChange(ids.filter(other => other !== id)) }}><X aria-hidden className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <Select
        label="Add someone"
        value=""
        placeholder={picked.length > 0 ? 'Add someone else' : 'Pick someone'}
        options={members.filter(({ id }) => !ids.includes(id)).map(({ id, name }) => [String(id), name])}
        onPick={id => { field.handleChange([...ids, Number(id)]) }}
        className="sm:w-48"
      />
      <Hint>{hint}</Hint>
      <Errors />
    </fieldset>
  )
}

/** Texts, one a line. */
function LinesField({ label, hint }: { label: string; hint: string }) {
  const field = useFieldContext<string[]>()
  return (
    <Labelled label={label}>
      <Textarea name={field.name} value={field.state.value.join('\n')} onChange={event => { field.handleChange(event.target.value.split('\n')) }} onBlur={field.handleBlur} aria-invalid={!field.state.meta.isValid} />
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

/** A checkbox per choice, shown by its label if there are `labels`, the field holding the checked ones in `choices` order. */
function ChoicesField({ label, choices, labels = {} }: { label: string; choices: readonly string[]; labels?: Record<string, string> }) {
  const field = useFieldContext<string[]>()
  const toggle = (choice: string, checked: boolean) => { field.handleChange(choices.filter(other => other === choice ? checked : field.state.value.includes(other))) }
  return (
    <fieldset className="flex flex-col gap-1.5 text-sm">
      <legend className="mb-1.5 font-medium">{label}</legend>
      {choices.map(choice => (
        <label key={choice} className="flex items-center gap-2">
          <Checkbox checked={field.state.value.includes(choice)} onChange={event => { toggle(choice, event.target.checked) }} />
          {labels[choice] ?? choice}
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
      <Checkbox name={field.name} checked={field.state.value} onChange={event => { field.handleChange(event.target.checked) }} onBlur={field.handleBlur} className="mt-0.5" />
      <span className="flex flex-col">
        {label}
        <Hint>{hint}</Hint>
      </span>
    </label>
  )
}

/** The main switch of a feature, named by `label` alone: its section says the rest. */
function SwitchField({ label }: { label: string }) {
  const field = useFieldContext<boolean>()
  return <Switch name={field.name} aria-label={label} checked={field.state.value} onChange={event => { field.handleChange(event.target.checked) }} onBlur={field.handleBlur} />
}

function TimeField({ label }: { label: string }) {
  const field = useFieldContext<TimeOfDay>()
  const { hour, minute } = field.state.value
  return (
    <Labelled label={label}>
      <TimePicker value={`${twoDigits(hour)}:${twoDigits(minute)}`} onPick={time => { field.handleChange({ hour: Number(time.slice(0, 2)), minute: Number(time.slice(3, 5)) }) }} />
    </Labelled>
  )
}

function YearlyDateField({ label, hint }: { label: string; hint?: string }) {
  const field = useFieldContext<MonthDay>()
  return (
    <Labelled label={label}>
      <YearlyDatePicker value={field.state.value} onPick={field.handleChange} />
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

function WeekdayField({ label }: { label: string }) {
  const field = useFieldContext<number>()
  return (
    <Labelled label={label}>
      <Select value={String(field.state.value)} options={WEEKDAYS.map((name, day) => [String(day), name])} onPick={day => { field.handleChange(Number(day)) }} className="sm:w-36" />
    </Labelled>
  )
}

/** The first field that says what is wrong, under a finger or the next key: it may be off the screen. */
const focusFirstError = (form: HTMLElement) => {
  form.querySelector('[role=alert]')?.closest('label, fieldset')?.querySelector<HTMLElement>('input, textarea, button')?.focus()
}

/** The form element around the fields, which say what is wrong themselves, in place of the browser. */
function Form({ className, children }: { className: string; children: ReactNode }) {
  const form = useFormContext()
  return (
    <form
      noValidate
      className={className}
      onSubmit={event => {
        event.preventDefault()
        const { currentTarget } = event
        // Refused by the server: the mutation's error, shown by the page, says why
        form.handleSubmit().catch(() => undefined).finally(() => {
          // Once the errors are on the page
          if (!form.state.isValid) requestAnimationFrame(() => { focusFirstError(currentTarget) })
        })
      }}
    >
      {children}
    </form>
  )
}

/** Off only while the form is being sent, or `waiting` for something else: pressed with an invalid field, it leads there. */
function SubmitButton({ waiting = false, children }: { waiting?: boolean; children: string }) {
  const form = useFormContext()
  return (
    <form.Subscribe selector={state => state.isSubmitting}>
      {isSubmitting => <Button type="submit" disabled={isSubmitting || waiting} className="sm:self-start">{children}</Button>}
    </form.Subscribe>
  )
}

/** A form saved as a whole: its fields, then Save and what came of it. */
function SavedForm({ saved, refused, children }: { saved: boolean; refused: string | undefined; children: ReactNode }) {
  return (
    <Form className="@container flex flex-col gap-4">
      {/* Side by side where the form is wide enough */}
      <div className="grid items-start gap-6 @4xl:grid-cols-2">{children}</div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SubmitButton>Save</SubmitButton>
        {saved && <p role="status" className="text-sm">Saved, good human! The bot uses it from now on.</p>}
      </div>
      {refused !== undefined && <Alert>{refused}</Alert>}
    </Form>
  )
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Errors, NumberField, TextField, SelectField, RadioField, OptionalSelectField, MembersField, LinesField, ChoicesField, CheckboxField, TimeField, YearlyDateField, WeekdayField, SwitchField },
  formComponents: { Form, SubmitButton, SavedForm }
})
