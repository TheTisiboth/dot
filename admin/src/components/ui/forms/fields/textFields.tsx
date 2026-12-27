import { Input, Textarea } from '../input'
import { useFieldContext } from './context'
import { FieldFrame, type FieldTexts } from './fieldFrame'

/** What a text control needs to edit this field, given the text it shows and what to do with a new one. */
const useTextControl = (value: string, change: (text: string) => void) => {
  const field = useFieldContext()
  return {
    'name': field.name,
    value,
    'onChange': ({ target }: { target: { value: string } }) => { change(target.value) },
    'onBlur': field.handleBlur,
    'aria-invalid': !field.state.meta.isValid
  }
}

/** Text, on several lines when `multiline`; blank means none when `optional`. */
export function TextField({ placeholder, multiline = false, rows, type = 'text', ...texts }: FieldTexts & { placeholder?: string; multiline?: boolean; rows?: number; type?: 'text' | 'url' }) {
  const field = useFieldContext<string | null | undefined>()
  const control = useTextControl(field.state.value ?? '', text => { field.handleChange(texts.optional && text === '' ? undefined : text) })
  return (
    <FieldFrame {...texts}>
      {multiline ? <Textarea {...control} placeholder={placeholder} rows={rows} /> : <Input {...control} placeholder={placeholder} type={type} />}
    </FieldFrame>
  )
}

/** Texts, one a line. */
export function LinesField(texts: FieldTexts) {
  const field = useFieldContext<string[]>()
  const control = useTextControl(field.state.value.join('\n'), text => { field.handleChange(text.split('\n')) })
  return <FieldFrame {...texts}><Textarea {...control} /></FieldFrame>
}

/** A number, with the `unit` it counts right after it; whole unless `step` says otherwise; blank means none when `optional`. */
export function NumberField({ unit, step, ...texts }: FieldTexts & { unit?: string; step?: number }) {
  const field = useFieldContext<number | null | undefined>()
  const value = field.state.value ?? NaN
  const change = (number: number) => { field.handleChange(texts.optional && Number.isNaN(number) ? undefined : number) }
  return (
    <FieldFrame {...texts}>
      <span className="flex items-center gap-2">
        <Input type="number" name={field.name} step={step} value={Number.isNaN(value) ? '' : value} onChange={event => { change(event.target.valueAsNumber) }} onBlur={field.handleBlur} aria-invalid={!field.state.meta.isValid} className="w-20" />
        {unit}
      </span>
    </FieldFrame>
  )
}
